export interface LeadBar {
  start: number;
  x: number;
  width: number;
  beats: { ms: number; x: number }[];
}
export interface LeadTab {
  bars: LeadBar[];
  strips: { x: number; width: number; height: number; svg: string }[];
  end: number;
}

/** All positions are in the backing clock, including pickups and tempo changes. */
export function leadPosition({ bars, end }: LeadTab, timeMs: number) {
  let index = 0, hi = bars.length;
  while (hi > index + 1) {
    const mid = (index + hi) >> 1;
    if (bars[mid].start <= timeMs) index = mid;
    else hi = mid;
  }
  const bar = bars[index];
  const notes = bar.beats;
  let i = notes.length - 1;
  while (i > 0 && notes[i].ms > timeMs) i--;
  const beat = notes[i];
  const next = notes[i + 1] ?? bars[index + 1]?.beats[0] ?? { ms: end, x: bar.x + bar.width };
  const fraction = Math.max(0, Math.min(1, (timeMs - beat.ms) / Math.max(1, next.ms - beat.ms)));
  return { index, noteX: beat.x, cursorX: beat.x + fraction * (next.x - beat.x) };
}
