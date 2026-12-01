import assert from "node:assert/strict";
import test from "node:test";
import { formSubmitEndpoints, postSuggestion } from "./delivery.ts";

const publicUrl = "https://formsubmit.co/test_public_form";
const { action, ajaxUrl } = formSubmitEndpoints(publicUrl);

test("les deux modes de soumission utilisent uniquement l’action publique opaque", () => {
  assert.equal(action, publicUrl);
  assert.equal(ajaxUrl, "https://formsubmit.co/ajax/test_public_form");
  for (const invalid of ["test_public_form", "https://formsubmit.co/confirm/test_token",
    "https://formsubmit.co/test@example.org", "https://formsubmit.co/test_public_form?to=elsewhere",
    "https://another.example/test_public_form"]) {
    assert.throws(() => formSubmitEndpoints(invalid));
  }
});

function draft(subject = "[FretLab] Message général") {
  const data = new FormData();
  data.set("_subject", subject);
  data.set("message", "  Question sur le lecteur.  ");
  return data;
}

test("un seul POST direct transmet l’objet, le message, la réponse facultative et le piège", async () => {
  const data = draft();
  data.set("email", " visiteur@example.org ");
  data.set("_honey", "honeypot");
  data.set("_cc", "ignored@example.org");
  const signal = new AbortController().signal;
  let count = 0;
  const result = await postSuggestion(ajaxUrl, data, signal, async (url, init) => {
    count++;
    assert.equal(url, ajaxUrl);
    assert.equal(init.method, "POST");
    assert.equal(init.signal, signal);
    assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "error");
    assert.deepEqual(JSON.parse(init.body), {
      _url: "https://fretlab.fr/suggestions/", _subject: "[FretLab] Message général",
      _honey: "honeypot", message: "Question sur le lecteur.", email: "visiteur@example.org",
    });
    return Response.json({ success: "true" });
  });
  assert.equal(count, 1);
  assert.deepEqual(result, { sent: true, status: 200 });
});

test("la suggestion anonyme est confirmée uniquement sur accord explicite de FormSubmit", async () => {
  const data = draft("[FretLab] Suggestion d’amélioration");
  const signal = new AbortController().signal;
  for (const [response, expected] of [
    [Response.json({ success: true }), true], [Response.json({ success: "false" }), false],
    [Response.json({ code: "SENT" }), false], [new Response("indisponible"), false],
    [Response.json({ success: true }, { status: 429 }), false],
  ]) {
    const result = await postSuggestion(ajaxUrl, data, signal, async (_url, init) => {
      const body = JSON.parse(init.body);
      assert.equal(body._subject, "[FretLab] Suggestion d’amélioration");
      assert.equal(body._honey, "");
      assert.equal(Object.hasOwn(body, "email"), false);
      return response;
    });
    assert.equal(result.sent, expected);
    assert.equal(result.status, response.status);
  }
});
