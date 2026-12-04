import { chordsAt, type BackingTrack, type ChordEvent } from "./backingTracks.ts";

/** Downbeats use the backing clock. All printed measure references are one-based. */
export interface ChartLayout {
  meter: string;
  startsMs: number[];
  sections: { bar: number; label: string }[];
  meters?: Record<number, string>;
  notes?: Record<number, string>;
  fermata?: number;
  /** Pairs of original transcription time and measured audio time, in ms. */
  chordClock?: [number, number][];
}

export interface ChartBar {
  number: number;
  startMs: number;
  endMs: number;
  meter: string;
  /** Beat zero denotes a pickup before the first downbeat. */
  chords: { symbol: string; beat: number; startMs: number }[];
  fermata: boolean;
}

export interface ChartRow {
  cells: { bar: ChartBar; occurrences: number[] }[];
  ranges: { first: number; last: number }[];
  section?: string;
  note?: string;
  showMeter: boolean;
  repeatStart: boolean;
  repeatEnd: boolean;
  repeatCount: number;
  segno: boolean;
  toCoda: boolean;
  dalSegno: boolean;
  coda: boolean;
  final: boolean;
}

export function chartBarAt(bars: ChartBar[], timeMs: number): ChartBar | undefined {
  let low = 0, high = bars.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (bars[mid].endMs <= timeMs) low = mid + 1;
    else high = mid;
  }
  const bar = bars[low];
  return bar && timeMs >= bar.startMs ? bar : undefined;
}

/** Old transcriptions can drift relative to the recording. Both views follow
 * the same corrected clock, including holes between annotated passages. */
export function playbackChords(track: BackingTrack): ChordEvent[] {
  const points = track.chart?.chordClock;
  if (!points) return track.chordTimeline;
  let index = 0;
  const project = (ms: number) => {
    while (index + 1 < points.length && points[index + 1][0] <= ms) index++;
    const [source, audio] = points[index];
    const next = points[index + 1];
    const scale = next && ms >= source ? (next[1] - audio) / (next[0] - source) : 1;
    return Math.max(0, Math.min(track.durationMs, audio + (ms - source) * scale));
  };
  return track.chordTimeline
    .map(event => ({ ...event, startMs: project(event.startMs), endMs: project(event.endMs) }))
    .filter(event => event.endMs > event.startMs);
}

export function activeChartChord(bar: ChartBar, timeline: ChordEvent[], timeMs: number): number {
  const symbol = chordsAt(timeline, timeMs).current?.symbol;
  return bar.chords.findLastIndex(chord => chord.startMs <= timeMs && chord.symbol === symbol);
}

function measureChords(events: ChordEvent[], first: number, start: number, downbeat: number, end: number, meter: string) {
  const units = Number(meter.split("/")[0]);
  const unitMs = (end - downbeat) / units;
  const tolerance = Math.min(180, unitMs / 4);
  const chords: ChartBar["chords"] = [];
  let previousEnd = start;
  function append(symbol: string, time: number) {
    if (chords.at(-1)?.symbol !== symbol) chords.push({ symbol, beat: 1, startMs: time });
  }
  for (let i = first; i < events.length && events[i].startMs < end; i++) {
    const event = events[i];
    const from = Math.max(start, event.startMs);
    const until = Math.min(end, event.endMs);
    // A slightly anticipated or late change belongs on one side of the barline.
    // Keep short passing chords even when they straddle that line.
    const overlap = until - from;
    const mostlyBefore = start - event.startMs >= overlap;
    const mostlyAfter = event.endMs - end > overlap;
    if (overlap <= tolerance && (mostlyBefore || mostlyAfter)) continue;
    if (chords.length && from - previousEnd >= unitMs / 2) append("—", previousEnd);
    append(event.symbol, from);
    previousEnd = until;
  }
  if (!chords.length) append("—", start);
  // A single chord labels the measure. Beat placement only separates changes
  // within it. The active chord still follows the exact recorded interval.
  if (chords.length > 1) {
    const pickup = chords[0].startMs < downbeat - unitMs / 2 && chords[1].startMs < downbeat + unitMs / 4;
    for (const subdivisions of [2, 4]) {
      for (const chord of chords) {
        const position = Math.max(0, chord.startMs - downbeat) / unitMs;
        const step = Math.min(units * subdivisions - 1, Math.round(position * subdivisions));
        chord.beat = 1 + step / subdivisions;
      }
      if (pickup) chords[0].beat = 0;
      if (new Set(chords.map(c => c.beat)).size === chords.length) break;
    }
  }
  return chords;
}

function measures(timeline: ChordEvent[], durationMs: number, chart: ChartLayout): ChartBar[] {
  let meter = chart.meter;
  let first = 0;
  return chart.startsMs.map((downbeat, index) => {
    const number = index + 1;
    meter = chart.meters?.[number] ?? meter;
    // Include any pickup in the first displayed measure.
    const startMs = index === 0 ? 0 : downbeat;
    const endMs = chart.startsMs[index + 1] ?? durationMs;
    while (first < timeline.length && timeline[first].endMs <= startMs) first++;
    return {
      number, startMs, endMs, meter, fermata: chart.fermata === number,
      chords: measureChords(timeline, first, startMs, downbeat, endMs, meter),
    };
  });
}

// Only fold phrases whose printed harmony and rhythm still agree after editorial changes.
function repeatedPhrase(keys: string[], start: number, end: number) {
  let length = Math.min(4, end - start);
  let count = 1;
  let saved = 0;
  for (let size = 1; size <= 16 && start + 2 * size <= end; size++) {
    let next = start + size;
    while (next < end && keys[next] === keys[start + (next - start) % size]) next++;
    const passes = Math.floor((next - start) / size);
    if (passes < 2 || size * passes < 4) continue;
    // Keep a four-measure line when a few identical measures form part of a longer phrase.
    if (size < 4 && size * passes < end - start && size * passes % 4 !== 0) continue;
    const savings = (passes - 1) * size;
    if (savings > saved) {
      length = size;
      count = passes;
      saved = savings;
    }
  }
  return { length, count };
}

function rangesFor(starts: number[], width: number) {
  const ranges: ChartRow["ranges"] = [];
  for (const first of starts) {
    const last = first + width - 1;
    const previous = ranges.at(-1);
    if (previous && previous.last + 1 === first) previous.last = last;
    else ranges.push({ first, last });
  }
  return ranges;
}

function* phrases(bars: ChartBar[], keys: string[], notes: ChartLayout["notes"], start: number, end: number) {
  while (start < end) {
    let limit = start + 1;
    while (limit < end && bars[limit].meter === bars[start].meter && !notes?.[limit + 1]) limit++;
    while (start < limit) {
      const { length, count } = repeatedPhrase(keys, start, limit);
      const next = start + length * count;
      yield { start, length, count, next };
      start = next;
    }
  }
}

export function buildChordChart(track: BackingTrack) {
  const chart = track.chart;
  const timeline = playbackChords(track);
  if (!chart) return { bars: [], rows: [], timeline };
  const bars = measures(timeline, track.durationMs, chart);
  const keys = bars.map(bar => JSON.stringify([
    bar.meter, bar.fermata, bar.chords.map(({ symbol, beat }) => [symbol, beat]),
    // Missing harmony is not evidence of a repeated phrase.
    bar.chords.some(chord => chord.symbol === "—") ? bar.number : null,
  ]));
  const sections = [...chart.sections];
  if (sections[0]?.bar !== 1) sections.unshift({ bar: 1, label: "" });
  const blocks = sections.map(({ bar, label }, i) => ({
    label, start: bar - 1, end: (sections[i + 1]?.bar ?? bars.length + 1) - 1,
  }));

  // A single D.S. al Coda is unambiguous when the penultimate section
  // reprises an entire earlier section. Otherwise keep the written order.
  const reprise = blocks.at(-2);
  const target = reprise && blocks.find(block =>
    block.end < reprise.start && block.label === reprise.label &&
    block.end - block.start === reprise.end - reprise.start &&
    bars.slice(block.start, block.end).every((bar, index) =>
      keys[block.start + index] === keys[reprise.start + index] &&
      chart.notes?.[bar.number] === chart.notes?.[reprise.start + index + 1]));

  const rows: ChartRow[] = [];
  for (const block of blocks) {
    if (target && block === reprise) continue;
    const returnsHere = block === target && reprise !== undefined;
    for (const { start, length, count, next } of phrases(bars, keys, chart.notes, block.start, block.end)) {
      for (let offset = 0; offset < length; offset += 4) {
        const line = start + offset;
        const width = Math.min(4, length - offset);
        const starts = Array.from({ length: count }, (_, pass) => line + 1 + pass * length);
        if (returnsHere) starts.push(...starts.map(n => n + reprise.start - block.start));
        const firstLine = line === block.start;
        const lastLine = next === block.end && offset + width === length;
        const cells = bars.slice(line, line + width).map((bar, col) => ({
          bar, occurrences: starts.map(n => n + col),
        }));
        rows.push({
          cells, ranges: rangesFor(starts, width),
          section: firstLine ? block.label || undefined : undefined,
          note: chart.notes?.[line + 1],
          showMeter: line === 0 || bars[line].meter !== bars[line - 1].meter,
          repeatStart: count > 1 && offset === 0,
          repeatEnd: count > 1 && offset + width === length,
          repeatCount: count,
          segno: returnsHere && firstLine,
          toCoda: returnsHere && lastLine,
          dalSegno: !!target && block.end === reprise?.start && lastLine,
          coda: !!target && block.start === reprise?.end && firstLine,
          final: block.end === bars.length && lastLine,
        });
      }
    }
  }
  return { bars, rows, timeline };
}
