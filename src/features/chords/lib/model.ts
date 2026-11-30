import { ROOTS, type ChordRoot, type ChordQuality } from "../../../domain/music/catalog.ts";
import { frenchNoteName, parseNote } from "../../../domain/music/pitch.ts";
export * from "../../../domain/music/catalog.ts";
export const ROOT_LABELS = Object.fromEntries(
  ROOTS.map(root => [root, frenchNoteName(parseNote(root)!.spelling)]),
) as Record<ChordRoot, string>;
// Low E -> high e; -1 = muted, 0 = open, positive frets are absolute.
export type SixStrings<T> = readonly [T, T, T, T, T, T];
export type Finger = 0 | 1 | 2 | 3 | 4;
export type Barre = {
  fret: number;
  fromString: number;
  toString: number;
  finger: Exclude<Finger, 0>;
};
export type ChordPosition = {
  id: string;
  frets: SixStrings<number>;
  fingers?: SixStrings<Finger>;
  baseFret: number;
  barres: readonly Barre[];
};
export type GuitarChord = {
  id: string;
  root: ChordRoot;
  quality: ChordQuality;
  displayName: string;
  positions: readonly ChordPosition[];
};
