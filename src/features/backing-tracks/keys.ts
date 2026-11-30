import { frenchNoteName, parseNote, SHARP_NOTES } from "../../domain/music/pitch.ts";

export type BackingTrackKeyRoot = typeof SHARP_NOTES[number];
// Reuse the shared chromatic reference rather than duplicate the note table.
export const BACKING_TRACK_KEYS = SHARP_NOTES.map(id => ({ id, label: id }));

function readBackingTrackKey(key: string) {
  const match = /^([A-G][#b♯♭]?)(m|\s+(?:minor|major|mineur|majeur))?$/.exec(key.trim());
  const note = match ? parseNote(match[1]) : null;
  if (!match || !note) return;
  const mode = ["m", "minor", "mineur"].includes(match[2]?.trim()) ? "mineur" : "majeur";
  return { note, mode };
}

/** Filter-only normalization. Stored spelling and mode are preserved. */
export function normalizeBackingTrackKeyRoot(key: string): BackingTrackKeyRoot | undefined {
  const parsed = readBackingTrackKey(key);
  return parsed && SHARP_NOTES[parsed.note.pitchClass];
}

export function formatBackingTrackKey(key: string): string {
  const parsed = readBackingTrackKey(key);
  return parsed ? `${frenchNoteName(parsed.note.spelling)} ${parsed.mode}` : key;
}
