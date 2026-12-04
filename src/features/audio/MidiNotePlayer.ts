import { AUDIO_START_DELAY } from "./AudioScheduler.ts";
import { loadSteelSample, steelSample, type GuitarNote } from "./steelGuitar.ts";

export type { GuitarNote } from "./steelGuitar.ts";

/** Load the entire phrase before scheduling it against one audio clock. */
export class MidiNotePlayer {
  private context: AudioContext | null = null;
  private voices = new Map<AudioBufferSourceNode, { gain: GainNode; start: number }>();
  private generation = 0;
  private disposed = false;
  private readonly noteStarts: (count: number, together: boolean) => number[];
  private readonly articulation: "ring" | "separate";

  constructor(noteStarts: (count: number, together: boolean) => number[], articulation: "ring" | "separate" = "ring") {
    this.noteStarts = noteStarts;
    this.articulation = articulation;
  }

  stop() {
    this.generation++;
    const now = this.context?.currentTime ?? 0;
    for (const [source, { gain, start }] of this.voices) {
      if (this.disposed || start >= now) {
        source.onended = null;
        source.stop();
        source.disconnect();
        gain.disconnect();
        continue;
      }
      // A short release avoids a click when moving quickly across the fretboard.
      const level = gain.gain.value;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(level, now);
      gain.gain.linearRampToValueAtTime(0, now + .012);
      source.stop(now + .012);
    }
    this.voices.clear();
  }

  async play(notes: readonly (number | GuitarNote)[], together: boolean, volume: number, onEnd: () => void) {
    this.stop();
    if (this.disposed) return;
    if (!notes.length) { onEnd(); return; }
    const starts = this.noteStarts(notes.length, together);
    const token = this.generation;
    const context = this.context ??= new AudioContext();
    try {
      if (context.state !== "running") await context.resume();
      if (token !== this.generation) return;
      const samples = await Promise.all(notes.map(async note => {
        const { url, rate } = steelSample(note);
        return { buffer: await loadSteelSample(context, url), rate };
      }));
      if (token !== this.generation) return;
      const start = context.currentTime + AUDIO_START_DELAY;
      const separate = this.articulation === "separate" && !together;
      // Identical simultaneous samples (the ear test's unison) add in phase.
      const unison = together && samples.every(s => s.buffer === samples[0].buffer && s.rate === samples[0].rate);
      const divisor = separate ? 1 : unison ? notes.length : Math.sqrt(notes.length);
      const level = Math.min(1, Math.max(0, volume)) / divisor;
      samples.forEach(({ buffer, rate }, index) => {
        const source = context.createBufferSource(), gain = context.createGain();
        source.buffer = buffer;
        source.playbackRate.value = rate;
        const time = start + starts[index];
        // Keep successive ear-test notes distinct. Let strums and arpeggios resonate.
        const next = starts[index + 1];
        const sustain = separate ? (next === undefined ? 1.6 : next - starts[index] - .035) : 3.2;
        const duration = Math.min(sustain, buffer.duration / rate);
        const release = Math.min(duration * .3, .42);
        gain.gain.setValueAtTime(level, time);
        gain.gain.setValueAtTime(level, time + duration - release);
        gain.gain.linearRampToValueAtTime(0, time + duration);
        source.connect(gain);
        gain.connect(context.destination);
        this.voices.set(source, { gain, start: time });
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
          this.voices.delete(source);
          if (token === this.generation && this.voices.size === 0) onEnd();
        };
        source.start(time);
        source.stop(time + duration);
      });
    } catch (error) {
      // An old load must never stop or report an error over a more recent note.
      if (token !== this.generation) return;
      this.stop();
      throw error;
    }
  }

  dispose() {
    this.disposed = true;
    this.stop();
    if (this.context) void this.context.close().catch(() => {});
    this.context = null;
  }
}
