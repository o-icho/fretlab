import { test } from "node:test";
import assert from "node:assert/strict";
import { EarAudio } from "./EarAudio.ts";
import { sampleTestContext } from "../audio/sampleTestContext.mjs";

test("horloge audio, arrêt pendant resume et nettoyage au démontage", async t => {
  const { voices } = sampleTestContext(t);
  let resume, closed = false;
  globalThis.AudioContext = class extends globalThis.AudioContext {
    state = "suspended";
    resume() {
      return new Promise(resolve => { resume = () => { this.state = "running"; resolve(); }; });
    }
    close() { closed = true; return super.close(); }
  };
  const audio = new EarAudio();
  let ended = 0;
  const pending = audio.play([48, 52, 55], false, .5, () => ended++);
  audio.stop(); resume(); await pending;
  assert.equal(voices.length, 0);
  await audio.play([48, 52, 55], false, .5, () => ended++);
  assert.deepEqual(voices.map(v => Math.round(v.startTime * 1000)), [10040, 10740, 11440]);
  assert.ok(voices[0].stopTime < voices[1].startTime);
  assert.equal(voices[0].gain.value, .5);
  for (const voice of voices) voice.onended();
  assert.equal(ended, 1);
  await audio.play([48, 55], true, 0, () => ended++);
  assert.equal(voices[3].startTime, voices[4].startTime);
  assert.equal(voices[3].gain.value, 0);
  audio.dispose();
  assert.equal(closed, true);
  assert.ok(voices.every(v => v.disconnected));
  assert.equal(ended, 1);
});

test("une ancienne requête en erreur ne coupe pas la note suivante et peut être retentée", async t => {
  const { voices } = sampleTestContext(t);
  const audio = new EarAudio();
  t.after(() => audio.dispose());
  let fail;
  globalThis.fetch.mock.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
  const old = audio.play([62], false, 1, () => assert.fail("lecture périmée"));
  let ended = 0;
  await audio.play([63], false, 1, () => ended++);
  fail(new Error("hors ligne"));
  await old;
  assert.equal(voices.length, 1);
  voices[0].onended();
  assert.equal(ended, 1);
  await audio.play([62], false, 1, () => {});
  assert.equal(voices.length, 2);
});

test("un unisson partage le décodage et un arrêt pendant le chargement reste silencieux", async t => {
  const { voices } = sampleTestContext(t);
  const audio = new EarAudio();
  t.after(() => audio.dispose());
  let finish;
  globalThis.fetch.mock.mockImplementationOnce(url => new Promise(resolve => {
    finish = () => resolve({ ok: true, arrayBuffer: async () => url });
  }));
  const pending = audio.play([66, 66], true, 1, () => assert.fail("lecture annulée"));
  assert.equal(globalThis.fetch.mock.callCount(), 1);
  audio.stop();
  finish();
  await pending;
  assert.equal(voices.length, 0);
  await audio.play([66, 66], true, 1, () => {});
  assert.deepEqual(voices.map(v => v.gain.value), [.5, .5]);
});
