import test from "node:test";
import assert from "node:assert/strict";
import { saveGuitarMix, saveNativeMix } from "./saveGuitarMix.ts";

test("the browser download uses the preview URL during the original click", async (t) => {
  const actions = [];
  const link = { click() { actions.push("click"); }, remove() { actions.push("remove"); } };
  t.after(() => { delete globalThis.document; });
  globalThis.document = {
    createElement(tag) { assert.equal(tag, "a"); return link; },
    body: { append(node) { assert.equal(node, link); actions.push("append"); } },
  };
  const saving = saveGuitarMix(new Blob(["mix"]), "blues.webm", "blob:local-preview");
  assert.deepEqual(actions, ["append", "click", "remove"]);
  assert.equal(link.href, "blob:local-preview");
  assert.equal(link.download, "blues.webm");
  assert.equal(await saving, true);
});

test("the system file receives the exact mix in ordered, bounded bridge calls", async () => {
  const bytes = Uint8Array.from({ length: 100_001 }, (_, index) => index % 251);
  const blob = new Blob([bytes], { type: "audio/webm;codecs=opus" });
  const parts = [];
  let written = 0, finished = false;
  const result = await saveNativeMix(blob, "test.webm", {
    async choose(options) {
      assert.deepEqual(options, { name: "test.webm", size: blob.size, mimeType: "audio/webm" });
      return { id: "document" };
    },
    async append({ id, offset, data }) {
      assert.equal(id, "document");
      assert.equal(offset, written);
      assert.ok(data.length <= 32768);
      const part = Buffer.from(data, "base64");
      parts.push(part);
      written += part.length;
    },
    async finish({ id }) { assert.equal(id, "document"); finished = true; },
  });
  assert.equal(result, true);
  assert.ok(finished);
  assert.deepEqual(Buffer.concat(parts), Buffer.from(bytes));
});

test("dismissing the picker does not start writing and an incomplete file is cancelled", async () => {
  const blob = new Blob(["guitar"], { type: "audio/mp4" });
  assert.equal(await saveNativeMix(blob, "take.m4a", { async choose() { return {}; } }), false);
  let cancelled = false;
  await assert.rejects(saveNativeMix(blob, "take.m4a", {
    async choose() { return { id: "file" }; },
    async append() { throw new Error("storage unavailable"); },
    async cancel({ id }) { assert.equal(id, "file"); cancelled = true; },
  }), /storage unavailable/);
  assert.ok(cancelled);
});
