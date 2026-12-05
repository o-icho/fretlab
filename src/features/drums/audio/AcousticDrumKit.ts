import { DRUM_INSTRUMENTS, type DrumInstrument } from "../../../domain/rhythm/drums.ts";
import { BasicDrumKit } from "./BasicDrumKit.ts";
import { STUDIO_BANKS } from "./studioBanks.ts";
import type { DrumSoundProvider } from "./DrumSoundProvider";

// Faders are shared by both players. Room sound and panning are in the recordings.
const LEVELS: Record<DrumInstrument, number> = {
  kick: 0.72, snare: 0.62,
  "closed-hat": 0.30, "open-hat": 0.32,
  "tom-low": 0.55, "tom-mid": 0.47, "tom-high": 0.54,
  ride: 0.36, crash: 0.41,
};
type Voice = { source: AudioBufferSourceNode; gain: GainNode };
type Bank = { buffer: AudioBuffer; next: number[] | null };

export class AcousticDrumKit implements DrumSoundProvider {
  private samples = new Map<DrumInstrument, Bank>();
  private loading = new Map<DrumInstrument, Promise<void>>();
  private abort = new AbortController();
  private fallback: BasicDrumKit | null = null;
  private voices = new Set<Voice>();
  private openHat: Voice | null = null;

  private context: AudioContext;
  private output: AudioNode;
  private limiter: DynamicsCompressorNode | null = null;
  private trim: GainNode | null = null;
  private instruments: readonly DrumInstrument[];
  constructor(context: AudioContext, output: AudioNode, instruments: readonly DrumInstrument[] = DRUM_INSTRUMENTS) {
    this.context = context;
    this.instruments = instruments;
    // An editor step can stack all nine accented sounds on one transient.
    if (instruments.length === DRUM_INSTRUMENTS.length) {
      this.limiter = context.createDynamicsCompressor();
      this.limiter.threshold.value = -3;
      this.limiter.knee.value = 1;
      this.limiter.ratio.value = 20;
      this.limiter.attack.value = 0;
      this.limiter.release.value = 0.1;
      // Leave 3 dB of output headroom after the compressor's automatic makeup gain.
      this.trim = context.createGain();
      this.trim.gain.value = 0.708;
      this.limiter.connect(this.trim);
      this.trim.connect(output);
    }
    this.output = this.limiter ?? output;
  }

  async prepare(preview?: DrumInstrument) {
    // A single pad preview only needs its own instrument. Reuse pending decodes on Play.
    await Promise.all((preview ? [preview] : this.instruments).map(instrument => {
      const existing = this.loading.get(instrument);
      if (existing) return existing;
      const pending = this.load(instrument);
      this.loading.set(instrument, pending);
      return pending;
    }));
  }

  private async load(instrument: DrumInstrument) {
    const signal = this.abort.signal;
    for (const kit of ["acoustic-studio", "metronome-kit"]) {
      if (signal.aborted) return;
      try {
        const response = await fetch(`/audio/${kit}/${instrument}.wav`, { signal });
        if (!response.ok) continue;
        const buffer = await this.context.decodeAudioData(await response.arrayBuffer());
        if (signal.aborted) return;
        const next = kit === "acoustic-studio" ? STUDIO_BANKS[instrument].layers.map(() => 0) : null;
        this.samples.set(instrument, { buffer, next });
        return;
      } catch {
        // Recover per instrument, first with the original single hit, then with synthesis.
      }
    }
  }

  private synth() {
    this.fallback ??= new BasicDrumKit(this.context, this.output);
    return this.fallback;
  }

  trigger(instrument: DrumInstrument, time: number, velocity: number) {
    if (velocity <= 0) return;
    const sample = this.samples.get(instrument);
    const hat = instrument === "closed-hat" || instrument === "open-hat";
    if (hat && this.openHat) {
      this.openHat.gain.gain.setTargetAtTime(0, time, 0.004);
      this.openHat.source.stop(time + 0.025);
      this.openHat = null;
    }
    if (!sample) {
      this.synth().trigger(instrument, time, velocity);
      return;
    }
    if (hat) this.fallback?.closeHat(time);
    const source = this.context.createBufferSource();
    source.buffer = sample.buffer;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(LEVELS[instrument] * velocity, time);
    source.connect(gain);
    gain.connect(this.output);

    const voice = { source, gain };
    this.voices.add(voice);
    if (instrument === "open-hat") this.openHat = voice;
    source.onended = () => {
      if (this.openHat === voice) this.openHat = null;
      this.voices.delete(voice);
      source.disconnect();
      gain.disconnect();
    };
    if (!sample.next) {
      source.start(time);
      return;
    }
    // Alternate real takes within the written dynamic. No pitch, timing or gain jitter.
    const { layers, slotMs } = STUDIO_BANKS[instrument];
    // The crash has two dynamics, so soft and normal share the first pair.
    const normal = layers.length === 3 ? 1 : 0;
    const layer = velocity >= .86 ? layers.length - 1 : velocity <= .5 ? 0 : normal;
    const first = layers.slice(0, layer).reduce((sum, count) => sum + count, 0);
    const take = first + sample.next[layer];
    sample.next[layer] = (sample.next[layer] + 1) % layers[layer];
    // Seconds remain valid when the browser resamples the WAV for its audio device.
    source.start(time, take * slotMs / 1000, slotMs / 1000);
  }

  click(time: number, accent: boolean) {
    this.synth().click(time, accent);
  }

  stop() {
    for (const { source, gain } of this.voices) {
      source.onended = null;
      source.stop();
      source.disconnect();
      gain.disconnect();
    }
    this.voices.clear();
    this.openHat = null;
    for (const bank of this.samples.values()) bank.next?.fill(0);
    this.fallback?.stop();
  }

  dispose() {
    this.abort.abort();
    this.stop();
    this.samples.clear();
    this.loading.clear();
    this.fallback = null;
    this.limiter?.disconnect();
    this.trim?.disconnect();
  }
}
