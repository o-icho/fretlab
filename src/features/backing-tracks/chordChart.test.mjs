import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { decodeContentTrack } from "./content.ts";
import { chordsAt } from "../../domain/music/backingTracks.ts";
import { activeChartChord, buildChordChart, chartBarAt, playbackChords } from "../../domain/music/chordChart.ts";

const root = new URL("../../../public/backing-tracks/", import.meta.url);
const load = id => JSON.parse(readFileSync(new URL(`${id}/Track_${id}.json`, root), "utf8"));
const track = id => decodeContentTrack(load(id));

test("chaque mesure du catalogue est jouée une fois après développement des reprises", () => {
  for (const dir of readdirSync(root, { withFileTypes: true })) {
    if (!dir.isDirectory() || dir.name.startsWith("_")) continue;
    const song = track(dir.name);
    const { bars, rows, timeline } = buildChordChart(song);
    assert.ok(bars.length && rows.length, song.title);
    assert.equal(bars[0].startMs, 0);
    assert.equal(bars.at(-1).endMs, song.durationMs);
    assert.equal(chartBarAt(bars, song.durationMs), undefined);
    const seen = [];
    for (const row of rows) {
      assert.ok(row.cells.length >= 1 && row.cells.length <= 4);
      for (const cell of row.cells) {
        for (const n of cell.occurrences) {
          seen.push(n);
          const bar = bars[n - 1];
          assert.equal(chartBarAt(bars, bar.startMs), bar);
          assert.equal(chartBarAt(bars, bar.endMs - 1), bar);
          assert.equal(bar.meter, cell.bar.meter);
          const printed = chord => [chord.symbol, chord.beat];
          assert.deepEqual(bar.chords.map(printed), cell.bar.chords.map(printed), song.title);
        }
      }
    }
    assert.deepEqual(seen.sort((a, b) => a - b), bars.map(bar => bar.number), song.title);
    assert.equal(timeline.length, song.chordTimeline.length);
    for (const event of timeline) {
      const middle = (event.startMs + event.endMs) / 2;
      const bar = chartBarAt(bars, middle);
      assert.equal(bar.chords[activeChartChord(bar, timeline, middle)]?.symbol, event.symbol,
        `${song.title}, mesure ${bar.number}`);
    }
  }
});

test("Psychedelic Slow Burn suit les sept lignes, le renvoi, la coda et le point d’orgue", () => {
  const { bars, rows, timeline } = buildChordChart(track("psychedelic-slow-burn"));
  assert.equal(bars.length, 58);
  assert.deepEqual(rows.map(row => row.repeatCount), [3, 1, 2, 2, 1, 3, 1]);
  assert.deepEqual(rows[0].cells[0].occurrences, [1, 5, 9]);
  assert.deepEqual(rows[2].cells[0].occurrences, [17, 21, 33, 37]);
  assert.deepEqual(rows[2].ranges, [{first:17,last:24}, {first:33,last:40}]);
  assert.ok(rows[2].segno && rows[2].toCoda && rows[3].dalSegno && rows[4].coda);
  assert.equal(chartBarAt(bars, 95079).number, 33);
  assert.equal(chartBarAt(bars, 118777).number, 41);
  assert.deepEqual(bars[56].chords.map(c => [c.symbol, c.beat]), [["G", 1], ["Aadd9", 3]]);
  assert.equal(activeChartChord(bars[56], timeline, 168056), 0);
  assert.equal(activeChartChord(bars[56], timeline, 168057), 1);
  assert.ok(rows.at(-1).final && bars.at(-1).fermata);
});

test("une correction propre au retour B déplie le renvoi et conserve la variante", () => {
  const song = track("psychedelic-slow-burn");
  song.chordTimeline.find(c => c.startMs === 95136).symbol = "G7";
  const { rows } = buildChordChart(song);
  assert.ok(!rows.some(row => row.dalSegno || row.segno));
  assert.equal(rows.flatMap(r => r.cells).find(c => c.occurrences.includes(33)).bar.chords[0].symbol, "G7");
});

test("le recalage des anciennes grilles conserve les corrections et les trous", () => {
  const shuffle = track("g-shuffles");
  const aligned = playbackChords(shuffle);
  assert.equal(chordsAt(aligned, 33000).current.symbol, "D");
  assert.equal(chordsAt(aligned, 241000).current.symbol, "D");
  assert.equal(chordsAt(shuffle.chordTimeline, 242000).current.symbol, "D");
  const { timeline, bars } = buildChordChart(track("a-frame-blues"));
  for (const time of [12000, 62000]) assert.equal(chordsAt(timeline, time).current.symbol, "C");
  assert.equal(chordsAt(timeline, 230000).current, undefined);
  assert.equal(chartBarAt(bars, 230000).chords[0].symbol, "—");
});

test("levée, changement de signature, répétition d’un symbole et intervalle sans relevé", () => {
  const song = {
    durationMs: 8000,
    chart: { meter: "4/4", startsMs: [1000, 5000], sections: [], meters: { 2: "3/4" } },
    chordTimeline: [
      { startMs: 0, endMs: 1000, symbol: "G" },
      { startMs: 1000, endMs: 2000, symbol: "D" },
      { startMs: 3000, endMs: 5000, symbol: "G" },
    ],
  };
  const { bars, rows, timeline } = buildChordChart(song);
  assert.deepEqual(bars[0].chords.map(c => [c.symbol, c.beat]), [["G", 0], ["D", 1], ["—", 2], ["G", 3]]);
  assert.equal(activeChartChord(bars[0], timeline, 3200), 3);
  assert.equal(activeChartChord(bars[0], timeline, 2400), -1);
  assert.ok(rows[1].showMeter);
  assert.equal(bars[1].meter, "3/4");
});

test("les anciennes fiches restent lisibles et les repères incohérents sont refusés", () => {
  const { chart, ...legacy } = load("psychedelic-slow-burn");
  assert.equal(decodeContentTrack(legacy).chart, undefined);
  for (const invalid of [
    { startsMs: [0, 0] }, { startsMs: [legacy.durationMs] }, { meter: "0/4" },
    { sections: [{bar:0,label:"A"}] }, { notes: { 999: "Fin" } }, { fermata: 1.5 },
    { chordClock: [[0, 10], [200, 5]] },
  ]) {
    assert.throws(() => decodeContentTrack({ ...legacy, chart: { ...chart, ...invalid } }));
  }
});
