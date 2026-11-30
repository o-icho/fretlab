import assert from "node:assert/strict";
import test from "node:test";
import { createSuggestionHandler } from "./suggestions.ts";

const origin = "https://fretlab.test";
const config = { apiKey: "test-key", fromEmail: "site@example.test", recipientEmail: "team@example.test" };
const draft = { category: "suggestion", message: "Une nouvelle gamme\nMerci !" };
const standardHeaders = { Origin: origin, "Content-Type": "application/json", "X-FretLab-Submission": "1" };

function fixture(overrides = {}) {
  const mail = [];
  const handle = createSuggestionHandler({ configuration: () => config, send: async (_, value) => { mail.push(value); }, ...overrides });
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
    { from: config.fromEmail, to: config.recipientEmail, subject: "[FretLab] Suggestion d’amélioration", text: draft.message },
    { from: config.fromEmail, to: config.recipientEmail, replyTo: "me@example.test", subject: "[FretLab] Message général", text: "Bonjour !" },
  ]);
});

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
  for (const key of Object.keys(config)) {
    const { post, mail } = fixture({ configuration: () => ({ ...config, [key]: undefined }) });
    const res = await post(draft);
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { code: "SERVER_CONFIGURATION_ERROR" });
    assert.equal(mail.length, 0);
  }
  const res = await fixture({ send: async () => { throw new Error(config.recipientEmail); } }).post(draft);
  assert.equal(res.status, 502);
  assert.deepEqual(await res.json(), { code: "SEND_FAILED" });
});
