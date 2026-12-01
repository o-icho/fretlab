import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createSuggestionHandler, sendSuggestion } from "./suggestions.ts";

const origin = "https://fretlab.test";
const recipientEmail = "team@example.test";
const draft = { category: "suggestion", message: "Une nouvelle gamme\nMerci !" };
const standardHeaders = { Origin: origin, "Content-Type": "application/json", "X-FretLab-Submission": "1" };

test("the emitted Vercel JavaScript starts and handles a CORS preflight", async t => {
  // Keep the emitted function next to installed packages for Node's ESM resolution.
  const root = fileURLToPath(new URL("../", import.meta.url));
  const output = await mkdtemp(join(root, "node_modules", ".fretlab-api-test-"));
  t.after(() => rm(output, { recursive: true, force: true }));
  await writeFile(join(output, "package.json"), '{"type":"module"}');
  execFileSync(process.execPath, [
    join(root, "node_modules/typescript/bin/tsc"), "--project", "api/tsconfig.json",
    "--noEmit", "false", "--incremental", "false", "--rootDir", ".", "--outDir", output,
  ], { cwd: root });
  const { default: endpoint } = await import(pathToFileURL(join(output, "api/suggestions.js")).href);
  const result = await endpoint.fetch(new Request(origin + "/api/suggestions", { method: "OPTIONS", headers: { Origin: origin } }));
  assert.equal(result.status, 204);
  assert.equal(result.headers.get("Access-Control-Allow-Origin"), origin);
});

function fixture(overrides = {}) {
  const mail = [];
  const handle = createSuggestionHandler({ recipient: () => recipientEmail, send: async value => { mail.push(value); }, ...overrides });
  const post = (body, headers = {}) => handle(new Request(origin + "/api/suggestions", {
    method: "POST", headers: { ...standardHeaders, ...headers }, body: typeof body === "string" ? body : JSON.stringify(body),
  }));
  return { mail, handle, post };
}

test("sends both categories to the server-configured address with an optional reply-to", async () => {
  const { mail, post } = fixture();
  for (const body of [draft, { category: "message", email: " me@example.test ", message: "  Bonjour !  " }]) {
    const response = await post(body);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { code: "SENT" });
  }
  assert.deepEqual(mail, [
    { to: recipientEmail, subject: "[FretLab] Suggestion d’amélioration", text: draft.message },
    { to: recipientEmail, replyTo: "me@example.test", subject: "[FretLab] Message général", text: "Bonjour !" },
  ]);
});

test("the FormSubmit request identifies the production form and includes the user's email only when supplied", async () => {
  for (const [success, replyTo] of [[true, undefined], ["true", "me@example.test"]]) {
    let calls = 0;
    await sendSuggestion({ to: recipientEmail, subject: "[FretLab] Test", text: "Bonjour !", replyTo }, async (url, options) => {
      calls++;
      assert.equal(url, "https://formsubmit.co/ajax/" + recipientEmail);
      assert.equal(options.method, "POST");
      assert.equal(options.redirect, "error");
      assert.ok(options.signal instanceof AbortSignal);
      const headers = new Headers(options.headers);
      assert.equal(headers.get("origin"), "https://fretlab.fr");
      assert.equal(headers.get("referer"), "https://fretlab.fr/suggestions/");
      assert.equal(headers.get("content-type"), "application/json");
      assert.deepEqual(JSON.parse(options.body), {
        _url: "https://fretlab.fr/suggestions/", _subject: "[FretLab] Test", message: "Bonjour !",
        ...(replyTo ? { email: replyTo } : {}),
      });
      return Response.json({ success });
    });
    assert.equal(calls, 1);
  }
});

test("provider failures and unexpected replies never produce a success confirmation", async () => {
  for (const response of [
    Response.json({ success: true }, { status: 429 }),
    Response.json({ success: "false" }), Response.json({ success: 1 }), Response.json({}), new Response("Confirmation required"),
  ]) {
    const fetcher = async () => response;
    const result = await fixture({ send: mail => sendSuggestion(mail, fetcher) }).post(draft);
    assert.equal(result.status, 502);
    assert.deepEqual(await result.json(), { code: "SEND_FAILED" });
  }
});

for (const stage of ["headers", "body"]) {
  test(`delivery is unconfirmed if the provider times out while waiting for the ${stage}`, async t => {
    const controller = new AbortController();
    t.mock.method(AbortSignal, "timeout", milliseconds => {
      assert.equal(milliseconds, 50_000);
      return controller.signal;
    });
    const expire = () => controller.abort(new DOMException("Deadline expired", "TimeoutError"));
    let attempts = 0;
    const fetcher = async (_url, { signal }) => {
      attempts++;
      assert.equal(signal, controller.signal);
      if (stage === "headers") {
        expire();
        signal.throwIfAborted();
      }
      return new Response(new ReadableStream({
        pull(stream) {
          expire();
          stream.error(new DOMException("Body interrupted", "AbortError"));
        },
      }, { highWaterMark: 0 }));
    };
    const response = await fixture({ send: mail => sendSuggestion(mail, fetcher) }).post(draft);
    assert.equal(response.status, 504);
    assert.deepEqual(await response.json(), { code: "DELIVERY_UNCONFIRMED" });
    assert.equal(attempts, 1);
  });
}

test("rejects malformed and oversized submissions before sending", async () => {
  const { mail, post } = fixture();
  const invalid = ["{", null, [], { ...draft, to: "unauthorized@example.test" }, { ...draft, category: "other" },
    { ...draft, message: "   " }, { ...draft, message: "x".repeat(4001) }, { ...draft, message: ["bonjour"] },
    { ...draft, email: "not-an-address" }, { ...draft, email: "friend@example.test\r\nBcc: other@example.test" },
    { ...draft, email: ["friend@example.test"] }, { ...draft, website: false }];
  for (const body of invalid) assert.equal((await post(body)).status, 400);
  assert.equal((await post(draft, { "Content-Type": "text/plain" })).status, 415);
  assert.equal((await post(draft, { "Content-Length": String(40 * 1024) })).status, 413);
  assert.equal((await post("x".repeat(40 * 1024))).status, 413);
  assert.equal((await post({ ...draft, website: "bot-filled" })).status, 200);
  assert.equal(mail.length, 0);
});

test("preflight supports web and Android and the submission header is required", async () => {
  const { handle, mail, post } = fixture();
  for (const allowed of [origin, "https://localhost"]) {
    const response = await handle(new Request(origin + "/api/suggestions", { method: "OPTIONS", headers: { Origin: allowed } }));
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), allowed);
    assert.ok(response.headers.get("Access-Control-Allow-Headers").includes("X-FretLab-Submission"));
  }
  assert.equal((await handle(new Request(origin + "/api/suggestions", { headers: { Origin: origin } }))).status, 405);
  for (const headers of [{ Origin: "https://elsewhere.test" }, { "X-FretLab-Submission": "" }]) assert.equal((await post(draft, headers)).status, 403);
  assert.equal(mail.length, 0);
});

test("rate limits concurrent deliveries by client and reopens after the window", async () => {
  let now = 1000;
  const { post, mail } = fixture({ now: () => now });
  const responses = await Promise.all(Array.from({ length: 6 }, () => post(draft, { "x-vercel-forwarded-for": "192.0.2.1" })));
  assert.equal(responses.filter(response => response.status === 200).length, 5);
  assert.equal(responses.find(response => response.status === 429)?.headers.get("Retry-After"), "600");
  assert.equal((await post(draft, { "x-vercel-forwarded-for": "192.0.2.2" })).status, 200);
  now += 600_000;
  assert.equal((await post(draft, { "x-vercel-forwarded-for": "192.0.2.1" })).status, 200);
  assert.equal(mail.length, 7);
});

test("configuration and transport failures expose neither addresses nor provider details", async () => {
  for (const invalid of [undefined, "", "team"]) {
    const { post, mail } = fixture({ recipient: () => invalid });
    const res = await post(draft);
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { code: "SERVER_CONFIGURATION_ERROR" });
    assert.equal(mail.length, 0);
  }
  const res = await fixture({ send: async () => { throw new Error(recipientEmail); } }).post(draft);
  assert.equal(res.status, 502);
  assert.deepEqual(await res.json(), { code: "SEND_FAILED" });
});
