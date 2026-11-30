import { CHORDS } from "../../../data/chords/dataset.ts";
import { parseChord } from "../../../domain/music/chords.ts";
import { chordFromSymbol, CHORD_TONE_INTERVALS } from "../../../domain/music/harmony.ts";
import { pitchClass } from "../../../domain/music/pitch.ts";
import type { ChordPosition, GuitarChord } from "./model.ts";
import { searchChord } from "./search.ts";
import { playedNotes } from "./voicing.ts";

// One bit per pitch class, independent of spelling, octave and doubled strings.
function pitchMask(notes: readonly number[]) {
  return notes.reduce((mask, note) => mask | (1 << pitchClass(note)), 0);
}

const voicings = new WeakMap<ChordPosition, { mask: number; bass: number }>();
function voicing(chord: GuitarChord, position: ChordPosition) {
  let value = voicings.get(position);
  if (!value) {
    const notes = playedNotes(chord, position).map(note => note.midi);
    value = { mask: pitchMask(notes), bass: pitchClass(Math.min(...notes)) };
    voicings.set(position, value);
  }
  return value;
}

function findPositions(named: GuitarChord | null, masks: ReadonlySet<number>, root: number, bass?: number) {
  function matching(chords: readonly GuitarChord[]) {
    const rootPositions: ChordPosition[] = [];
    const inversions: ChordPosition[] = [];
    const seen = new Set<string>();
    for (const chord of chords) {
      for (const position of chord.positions) {
        const sound = voicing(chord, position);
        if (!masks.has(sound.mask) || (bass !== undefined && bass !== sound.bass)) continue;
        const frets = position.frets.join(",");
        if (seen.has(frets)) continue;
        seen.add(frets);
        (sound.bass === root ? rootPositions : inversions).push(position);
      }
    }
    return [...rootPositions, ...inversions];
  }
  const preferred = named && matching([named]);
  return preferred?.length ? preferred : matching(CHORDS);
}

export function positionsForChordTones(symbol: string, notes: readonly number[], root: number) {
  return findPositions(searchChord(symbol), new Set([pitchMask(notes)]), pitchClass(root));
}

export function resolveChordPositions(symbol: string): readonly ChordPosition[] {
  const named = searchChord(symbol);
  const harmony = chordFromSymbol(named?.displayName ?? symbol);
  if (!harmony?.pitches || !harmony.quality) {
    if (!named) return [];
    const bass = harmony?.parsed.bass?.pitchClass;
    return bass === undefined ? named.positions : named.positions.filter(p => voicing(named, p).bass === bass);
  }

  const { root, bass, suffix } = harmony.parsed;
  const masks = new Set([pitchMask(harmony.pitches)]);
  const intervals = CHORD_TONE_INTERVALS[harmony.quality];
  // Recognize the dictionary's actual reduced extended voicings (e.g. G13 on
  // six strings). Keep the root, defining tones and the requested slash bass.
  if (intervals.length >= 4) {
    const upper = bass ? searchChord(root.name + suffix) : named;
    if (upper) {
      const highest = Math.max(...intervals);
      const tones = (steps: readonly number[]) => pitchMask(steps.map(step => root.pitchClass + step));
      const allowed = tones(intervals);
      const required = tones(intervals.filter(step => step !== 7 && !(step > 12 && step < highest)));
      for (const position of upper.positions) {
        const { mask } = voicing(upper, position);
        if ((mask & allowed) === mask && (mask & required) === required) {
          masks.add(bass ? mask | (1 << bass.pitchClass) : mask);
        }
      }
    }
  }
  return findPositions(named, masks, root.pitchClass, bass?.pitchClass);
}

export function resolveBackingChordDiagram(symbol: string): {
  name: string;
  positions: readonly ChordPosition[];
  separateBass?: string;
} {
  const positions = resolveChordPositions(symbol);
  if (!positions.length) {
    const parsed = parseChord(symbol);
    if (parsed?.bass) {
      const name = parsed.root.name + parsed.suffix;
      const upperPositions = resolveChordPositions(name);
      if (upperPositions.length) return { name, positions: upperPositions, separateBass: parsed.bass.name };
    }
  }
  return { name: symbol, positions };
}
