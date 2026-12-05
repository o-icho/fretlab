import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createGroovePlayer } from "./GroovePlayer.ts";
import { AUDIO_START_DELAY } from "../audio/AudioScheduler.ts";
import { BasicDrumKit } from "../drums/audio/BasicDrumKit.ts";
import { AcousticDrumKit } from "../drums/audio/AcousticDrumKit.ts";
import { STUDIO_BANKS } from "../drums/audio/studioBanks.ts";
import { DrumPlayer } from "../drums/audio/DrumPlayer.ts";
import { DRUM_INSTRUMENTS } from "../../domain/rhythm/drums.ts";
import { metronomeGroove } from "./groove.ts";

function setup(t, bpm, fetchRecording = (path) => Promise.resolve(new Response(path)), makePlayer = createGroovePlayer) {
  const requests = [], sources = [], gains = [], contexts = [], timers = new Map();
  let nextId = 0, interruptions = 0;
  t.mock.method(globalThis, "fetch", (path, { signal }) => {
    requests.push({ path, signal });
    return fetchRecording(path, signal);
  });
  t.mock.method(globalThis, "setTimeout", (fn) => { timers.set(++nextId, fn); return nextId; });
  t.mock.method(globalThis, "clearTimeout", (id) => timers.delete(id));
  globalThis.AudioContext = class {
    currentTime = 0;
    state = "suspended";
    destination = {};
    sampleRate = 32000;
    constructor() { contexts.push(this); }
    async resume() { this.state = "running"; }
    async close() { this.state = "closed"; }
    async decodeAudioData(data) { return { path: new TextDecoder().decode(data) }; }
    createBuffer(_channels, length) { return { getChannelData: () => new Float32Array(length) }; }
    createDynamicsCompressor() {
      return { threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect() {}, disconnect() {} };
    }
    createGain() {
      const node = {
        gain: { setValueAtTime(value) { this.value = value; }, setTargetAtTime() {} },
        connect() {}, disconnect() {},
      };
      gains.push(node);
      return node;
    }
    createBufferSource() {
      const node = {
        playbackRate: { value: 1 }, stops: [],
        start(time, offset = 0, duration) { Object.assign(this, { startTime: time, offset, duration }); },
        stop(time) { this.stops.push(time); },
        connect(node) { this.output = node; }, disconnect() { this.disconnected = true; },
      };
      sources.push(node);
      return node;
    }
  };
  const engine = makePlayer({ bpm, volume: 0.76, signature: "6/8" }, () => interruptions++);
  t.after(() => { engine.dispose(); delete globalThis.AudioContext; });
  function advance(time) {
    contexts[0].currentTime = time;
    const [id, tick] = [...timers][0];
    timers.delete(id);
    tick();
  }
  return { engine, requests, sources, gains, contexts, timers, advance, interruptions: () => interruptions };
}

function makeEditorPlayer({ bpm, volume, signature }, onInterrupted) {
  return new DrumPlayer({ bpm, volume, pattern: metronomeGroove(signature), countIn: 0 }, null, onInterrupted);
}

test("the editor previews nine distinct recordings at rest without starting the loop", async (t) => {
  const s = setup(t, 120, undefined, makeEditorPlayer);
  for (const instrument of DRUM_INSTRUMENTS) await s.engine.preview(instrument, 0.75);
  assert.deepEqual(s.sources.map(source => source.buffer.path), DRUM_INSTRUMENTS.map(name => `/audio/acoustic-studio/${name}.wav`));
  assert.equal(s.requests.length, 9);
  assert.equal(s.contexts.length, 1);
  assert.equal(s.timers.size, 0);
  assert.equal(s.gains[0].gain.value, 0.76);
  assert.equal(await s.engine.start(), true);
  assert.ok(s.sources.slice(0, 9).every(source => source.disconnected));
  const scheduled = s.sources.length;
  await s.engine.preview("snare", 1);
  assert.equal(s.sources.length, scheduled);
  s.engine.stop();
  assert.equal(s.timers.size, 0);
});

test("an interrupted preview cannot sound when sample loading finishes", async (t) => {
  const loading = Promise.withResolvers();
  const s = setup(t, 100, path => loading.promise.then(() => new Response(path)), makeEditorPlayer);
  const preview = s.engine.preview("tom-mid", 1);
  await Promise.resolve();
  assert.deepEqual(s.requests.map(r => r.path), ["/audio/acoustic-studio/tom-mid.wav"]);
  s.engine.stop();
  loading.resolve();
  await preview;
  assert.equal(s.sources.length, 0);
});

for (const bpm of [30, 300]) {
  test(`sampled groove loops and chokes the open hat at the next downbeat at ${bpm} BPM`, async (t) => {
    const s = setup(t, bpm);
    assert.equal(s.contexts.length, 0);
    assert.equal(await s.engine.start(), true);
    assert.deepEqual(s.requests.map(r => r.path), ["kick", "snare", "closed-hat", "open-hat"].map(name => `/audio/acoustic-studio/${name}.wav`));
    assert.equal(s.gains[0].gain.value, 0.76);
    const eighth = 60 / bpm / 3;
    for (let n = 1; n <= 6; n++) s.advance(AUDIO_START_DELAY + n * eighth - 0.02);
    const kicks = s.sources.filter(s => s.buffer.path.endsWith("/kick.wav"));
    assert.equal(kicks.length, 2);
    assert.equal(kicks[0].startTime, AUDIO_START_DELAY);
    const nextMeasure = AUDIO_START_DELAY + 6 * eighth;
    assert.ok(Math.abs(kicks[1].startTime - nextMeasure) < 1e-8);
    const openHat = s.sources.find(s => s.buffer.path.endsWith("/open-hat.wav"));
    assert.ok(Math.abs(openHat.stops[0] - nextMeasure - 0.025) < 1e-8);
    const context = s.contexts[0];
    context.state = "suspended";
    context.onstatechange();
    assert.equal(s.interruptions(), 1);
    assert.equal(s.timers.size, 0);
    assert.ok(s.sources.every(s => s.disconnected));
    s.engine.dispose();
    assert.equal(context.state, "closed");
  });
}

test("closing the groove while recordings load aborts requests and schedules no voices", async (t) => {
  const loading = Promise.withResolvers();
  const s = setup(t, 120, () => loading.promise);
  const started = s.engine.start();
  await Promise.resolve();
  assert.equal(s.requests.length, 4);
  s.engine.dispose();
  assert.ok(s.requests.every(r => r.signal.aborted));
  loading.reject(new Error("Aborted"));
  assert.equal(await started, false);
  assert.equal(s.sources.length, 0);
  assert.equal(s.timers.size, 0);
  assert.equal(s.contexts[0].state, "closed");
});

test("missing instruments fall back independently to a single hit or to synthesis", async (t) => {
  const s = setup(t, 120, path => Promise.resolve(new Response(path, {
    status: path.endsWith("/kick.wav") || path === "/audio/acoustic-studio/closed-hat.wav" ? 404 : 200,
  })));
  const synth = t.mock.method(BasicDrumKit.prototype, "trigger", () => {});
  assert.equal(await s.engine.start(), true);
  assert.deepEqual(synth.mock.calls.map(c => c.arguments[0]), ["kick"]);
  assert.equal(s.sources[0].buffer.path, "/audio/metronome-kit/closed-hat.wav");
  assert.equal(s.sources[0].duration, undefined);
  for (let n = 1; n <= 3; n++) s.advance(AUDIO_START_DELAY + n / 6 - .02);
  assert.ok(s.sources.some(source => source.buffer.path === "/audio/acoustic-studio/snare.wav"));
  s.engine.stop();
  assert.equal(s.timers.size, 0);
});

test("Acoustic Studio alternates within each dynamic, preserving time, pitch and written gain", async t => {
  const s = setup(t, 120);
  const kit = new AcousticDrumKit(new AudioContext(), {}, ["snare"]);
  await Promise.all([kit.prepare("snare"), kit.prepare()]);
  assert.equal(s.requests.length, 1);
  const velocities = [.75, .3, 1, .75, .3, .75, .75, .75];
  kit.trigger("snare", 0, 0);
  velocities.forEach((velocity, i) => kit.trigger("snare", 1 + i / 4, velocity));
  const slots = [4, 0, 8, 5, 1, 6, 7, 4];
  assert.equal(s.sources.length, slots.length);
  s.sources.forEach((source, i) => {
    assert.equal(source.startTime, 1 + i / 4);
    assert.equal(source.playbackRate.value, 1);
    assert.equal(source.output.gain.value, .62 * velocities[i]);
    assert.equal(source.offset, slots[i] * 950 / 1000);
    assert.equal(source.duration, .95);
  });
  kit.stop();
  kit.trigger("snare", 4, .75);
  assert.equal(s.sources.at(-1).offset, s.sources[0].offset);
  kit.dispose();
});

test("all 68 stereo hits are distinct, aligned and separated by silence", () => {
  const hashes = new Set();
  for (const name of DRUM_INSTRUMENTS) {
    const { slotMs, layers } = STUDIO_BANKS[name];
    const wav = readFileSync(new URL(`../../../public/audio/acoustic-studio/${name}.wav`, import.meta.url));
    assert.equal(wav.toString("ascii", 0, 4), "RIFF");
    assert.equal(wav.readUInt16LE(20), 1);
    assert.equal(wav.readUInt16LE(22), 2);
    assert.equal(wav.readUInt32LE(24), 44100);
    assert.equal(wav.readUInt16LE(34), 16);
    const stride = slotMs * 44100 / 1000 * 4;
    const pcm = wav.subarray(44);
    assert.equal(pcm.length, stride * layers.reduce((a, b) => a + b, 0), name);
    for (let offset = 0; offset < pcm.length; offset += stride) {
      const hit = pcm.subarray(offset, offset + stride);
      assert.ok(hit.subarray(0, 4 * 132).some(byte => byte !== 0), name);
      assert.ok(hit.subarray(-4 * 440).every(byte => byte === 0), name);
      hashes.add(createHash("sha256").update(hit).digest("hex"));
    }
  }
  assert.equal(hashes.size, 68);
});
