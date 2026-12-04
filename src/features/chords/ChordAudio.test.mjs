import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { ChordAudio } from "./ChordAudio.ts";
import { sampleTestContext } from "../audio/sampleTestContext.mjs";
import { steelSample } from "../audio/steelGuitar.ts";
import { TUNINGS } from "../../domain/music/tuning.ts";

test("le barré de Do en case 8 joue chaque corde au médiator ou en arpège", async t => {
  const { voices, requests } = sampleTestContext(t);
  const audio = new ChordAudio();
  t.after(() => audio.dispose());
  const notes = [48, 55, 60, 64, 67, 72].map((midi, stringIndex) => ({ midi, stringIndex }));
  await audio.play(notes, true, .85, () => {});
  const expected = notes.map(({ midi, stringIndex }) => `/audio/steel-guitar/s${6 - stringIndex}-${midi}.mp3`);
  assert.deepEqual(voices.map(v => v.buffer.url), expected);
  assert.ok(voices.every(v => v.playbackRate.value === 1));
  assert.deepEqual(voices.map(v => Math.round(1000 * (v.startTime - voices[0].startTime))), [0, 12, 24, 36, 48, 60]);

  let ended = 0;
  await audio.play(notes, false, .85, () => ended++);
  const arpeggio = voices.slice(6);
  assert.deepEqual(arpeggio.map(v => v.buffer.url), expected);
  assert.deepEqual(requests, expected, "les sons déjà décodés sont réutilisés");
  for (let i = 0; i < arpeggio.length; i++) {
    if (i) {
      assert.ok(arpeggio[i].startTime > arpeggio[i - 1].startTime);
      assert.ok(arpeggio[i - 1].stopTime > arpeggio[i].startTime);
    }
    assert.equal(ended, 0);
    arpeggio[i].onended();
  }
  assert.equal(ended, 1);
});

test("chaque case de chaque accordage utilise un fichier local de la bonne corde à la bonne hauteur", () => {
  const used = new Set();
  for (const tuning of TUNINGS) {
    tuning.strings.forEach((open, stringIndex) => {
      for (let fret = 0; fret <= 24; fret++) {
        const midi = open + fret;
        const { url, rate } = steelSample({ midi, stringIndex });
        assert.match(url, new RegExp(`/s${6 - stringIndex}-`));
        const recorded = Number(url.match(/-(\d+)\.mp3$/)[1]);
        assert.ok(Math.abs(recorded + 12 * Math.log2(rate) - midi) < 1e-8);
        assert.ok(Math.abs(recorded - midi) <= 4);
        used.add(url);
      }
    });
  }
  assert.equal(used.size, 125);
  for (const url of used) assert.ok(existsSync(new URL(`../../../public${url}`, import.meta.url)), url);
});
