import { STANDARD_TUNING } from "../../domain/music/tuning.ts";

/** stringIndex runs from low E (0) to high E (5), as on the FretLab fretboard. */
export type GuitarNote = { midi: number; stringIndex: number };

export function steelSample(note: number | GuitarNote) {
  const midi = typeof note === "number" ? note : note.midi;
  const strings = STANDARD_TUNING.strings;
  // Ear exercises have no fingering. Use first position, then move up the high E.
  const index = typeof note === "number"
    ? strings.reduce((best, open, i) => open <= midi ? i : best, 0)
    : note.stringIndex;
  const open = strings[index];
  if (!Number.isInteger(midi) || open === undefined) throw new RangeError("Note de guitare invalide");
  // The bank covers frets 0–20, except B2 on low E. Preserve the string's
  // timbre for that gap, lower tunings and frets 21–24 by shifting its nearest sample.
  let recorded = Math.max(open, Math.min(open + 20, midi));
  if (index === 0 && recorded === 47) recorded = 46;
  return {
    url: `/audio/steel-guitar/s${strings.length - index}-${recorded}.mp3`,
    rate: 2 ** ((midi - recorded) / 12),
  };
}

// AudioBuffers are reusable across player contexts. Bound decoded mono audio
// to roughly 16 MiB at 48 kHz, even after exploring the entire neck.
const cache = new Map<string, AudioBuffer>();
// A player may close its context while fetching. Only share finished decodes
// with other players so a new chord never depends on a closed context.
const loading = new WeakMap<AudioContext, Map<string, Promise<AudioBuffer>>>();
const MAX_BUFFERS = 24;

export async function loadSteelSample(context: AudioContext, url: string): Promise<AudioBuffer> {
  const cached = cache.get(url);
  if (cached) {
    cache.delete(url);
    cache.set(url, cached);
    return cached;
  }
  const requests = loading.get(context) ?? new Map<string, Promise<AudioBuffer>>();
  const pending = requests.get(url);
  if (pending) return pending;
  loading.set(context, requests);
  const request = fetch(url).then(async response => {
    if (!response.ok) throw new Error(`Échantillon indisponible (${response.status})`);
    return context.decodeAudioData(await response.arrayBuffer());
  });
  requests.set(url, request);
  try {
    const buffer = await request;
    cache.set(url, buffer);
    if (cache.size > MAX_BUFFERS) cache.delete(cache.keys().next().value!);
    return buffer;
  } finally {
    requests.delete(url);
  }
}
