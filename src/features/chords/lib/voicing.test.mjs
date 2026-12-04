import assert from "node:assert/strict";
import test from "node:test";
import { CHORDS } from "../../../data/chords/dataset.ts";
import { STANDARD_TUNING } from "../../../domain/music/tuning.ts";
import { searchChord } from "./search.ts";
import { resolveBackingChordDiagram, resolveChordPositions } from "./symbolPositions.ts";
import { playedNotes } from "./voicing.ts";

test("the C barre at fret eight keeps all six strings and their octaves", () => {
  const chord = searchChord("C");
  const notes = playedNotes(chord, chord.positions.find((position) => position.baseFret === 8));
  assert.deepEqual(notes.map((n) => n.name), ["C", "G", "C", "E", "G", "C"]);
  assert.deepEqual(notes.map((n) => n.midi), [48, 55, 60, 64, 67, 72]);
});

test("muted strings are skipped and pitches follow the diagram even when they cross", () => {
  const chord = searchChord("C");
  assert.deepEqual(playedNotes(chord, chord.positions[0]).map((n) => n.midi), [48, 52, 55, 60, 64]);
  const add9 = searchChord("Cadd9");
  const crossed = add9.positions.find((position) => position.frets.join() === "8,7,0,0,8,0");
  assert.deepEqual(playedNotes(add9, crossed).map((n) => n.midi), [48, 52, 50, 55, 67, 64]);
});

test("les cordes gardent leur indice après une corde muette et sur deux mi à l’unisson", () => {
  const chord = searchChord("Calt");
  const position = chord.positions.find(p => p.frets.join() === "-1,3,4,5,5,0");
  const notes = playedNotes(chord, position);
  assert.deepEqual(notes.map(n => [n.stringIndex, n.midi]), [[1, 48], [2, 54], [3, 60], [4, 64], [5, 64]]);
});

test("the names match the requested chord spelling and its altered extensions", () => {
  for (const [symbol, required] of [["Db", ["Db", "F", "Ab"]], ["C#", ["C#", "E#", "G#"]], ["C7#9", ["Bb", "D#"]], ["C9#11", ["F#"]]]) {
    const chord = searchChord(symbol);
    const names = playedNotes(chord, chord.positions[0]).map((note) => note.name);
    for (const name of required) assert.ok(names.includes(name), symbol + " requires " + name);
  }
});

function midiNotes(position) {
  return position.frets.flatMap((fret, index) => fret < 0 ? [] : [STANDARD_TUNING.strings[index] + fret]);
}

test("les accords du lecteur utilisent des doigtés réels avec les notes et la basse demandées", () => {
  const catalogue = new Set(CHORDS.flatMap(chord => chord.positions));
  for (const [symbol, tones, bass] of [
    ["D/F#", [2, 6, 9], 6], ["Am7/G", [9, 0, 4, 7], 7],
    ["B7sus2/A", [11, 1, 6, 9], 9], ["C7sus2", [0, 2, 7, 10], undefined],
  ]) {
    const positions = resolveChordPositions(symbol);
    assert.ok(positions.length > 0, symbol);
    assert.equal(new Set(positions.map(position => position.frets.join(","))).size, positions.length);
    for (const position of positions) {
      assert.ok(catalogue.has(position), symbol);
      const notes = midiNotes(position);
      assert.deepEqual(new Set(notes.map(note => note % 12)), new Set(tones), symbol);
      if (bass !== undefined) assert.equal(Math.min(...notes) % 12, bass, symbol);
    }
  }
  assert.deepEqual(resolveChordPositions("D/Gb"), resolveChordPositions("D/F#"));
});

test("les treizièmes restent jouables et les symboles sans diagramme ne changent pas d’accord", () => {
  const positions = resolveChordPositions("G13");
  assert.ok(positions.length > 0);
  for (const position of positions) {
    const tones = new Set(midiNotes(position).map(note => note % 12));
    for (const required of [7, 11, 5, 4]) assert.ok(tones.has(required), "Sol, Si, Fa et Mi requis");
  }
  for (const symbol of ["N.C.", "?", "Fmaj9/C"]) assert.deepEqual(resolveChordPositions(symbol), []);
});

test("l’accompagnement indique la basse séparée uniquement si le renversement exact manque", () => {
  const exact = resolveBackingChordDiagram("D/F#");
  assert.equal(exact.name, "D/F#");
  assert.equal(exact.separateBass, undefined);
  assert.deepEqual(exact.positions, resolveChordPositions("D/F#"));
  const upper = resolveBackingChordDiagram("Fmaj9/C");
  assert.equal(upper.name, "Fmaj9");
  assert.equal(upper.separateBass, "C");
  assert.ok(upper.positions.length > 0);
  assert.deepEqual(upper.positions, resolveChordPositions("Fmaj9"));
  assert.equal(resolveBackingChordDiagram("Am7b5/Eb").separateBass, "Eb");
  for (const name of ["N.C.", "inconnu/C", "C7no13/E"]) {
    assert.deepEqual(resolveBackingChordDiagram(name), { name, positions: [] });
  }
});
