import test from "node:test";
import assert from "node:assert/strict";
import { GuitarTakeRecorder, isGuitarRecordingSupported } from "./GuitarTakeRecorder.ts";

const options = { backingUrl: "https://audio.example/music.mp3", playbackRate: 0.75, volume: 0.8, deviceId: "interface" };

function stream(latency = 0) {
  const track = {
    readyState: "live", stops: 0,
    stop() { this.stops++; this.readyState = "ended"; },
    getSettings: () => ({ latency }),
  };
  return { track, getTracks: () => [track], getAudioTracks: () => [track] };
}

function browser(t, { outputLatency = 0, exportedType = "audio/webm;codecs=opus", brokenPlay = 0 } = {}) {
  const session = {
    log: [], graph: [], gains: [], completions: [], errors: [], times: [],
    permission: Promise.withResolvers(), mic: stream(), mixed: stream(),
  };
  function install(name, value) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, writable: true, configurable: true });
    t.after(() => previous ? Object.defineProperty(globalThis, name, previous) : delete globalThis[name]);
  }
  function node(name) {
    return { name, connect(other) { session.graph.push([name, other.name]); } };
  }
  install("requestAnimationFrame", callback => { session.frame = callback; return 1; });
  install("cancelAnimationFrame", () => { session.frame = undefined; });
  install("Audio", class {
    currentTime = 0;
    plays = 0;
    constructor() { session.audio = this; }
    set src(url) { session.src = [url, this.crossOrigin]; }
    async play() {
      this.plays++;
      session.log.push(["play", this.currentTime]);
      if (this.plays === brokenPlay) throw new DOMException("Playback failed", "NotSupportedError");
      if (this.plays === 1) this.currentTime = 1.5;
    }
    pause() { session.log.push("pause"); }
    removeAttribute(name) { assert.equal(name, "src"); }
    load() { session.log.push("unload"); }
  });
  install("AudioContext", class {
    state = "running";
    destination = node("speakers");
    outputLatency = outputLatency;
    constructor() { session.context = this; }
    async resume() {}
    async close() { this.state = "closed"; }
    createMediaElementSource() { return node("backing"); }
    createMediaStreamSource(input) { assert.equal(input, session.mic); return node("mic"); }
    createMediaStreamDestination() { return { ...node("encoder"), stream: session.mixed }; }
    createGain() {
      const gain = { ...node("gain" + session.gains.length), gain: { value: 1 } };
      session.gains.push(gain);
      return gain;
    }
    createDelay() { return session.delay = { ...node("alignment"), delayTime: { value: 0 } }; }
  });
  install("navigator", { mediaDevices: {
    getSupportedConstraints: () => ({ echoCancellation: true, noiseSuppression: true, autoGainControl: true }),
    getUserMedia(constraints) { session.constraints = constraints; return session.permission.promise; },
  } });
  install("MediaRecorder", class {
    state = "inactive";
    static isTypeSupported(type) { return type.startsWith("audio/mp4"); }
    constructor(mixed, config) { assert.equal(mixed, session.mixed); this.mimeType = config.mimeType; }
    start() { this.state = "recording"; session.log.push("record"); }
    stop() {
      this.state = "inactive";
      if (exportedType) this.ondataavailable?.({ data: new Blob(["mixed sound"], { type: exportedType }) });
      this.onstop?.();
    }
  });
  session.engine = new GuitarTakeRecorder({
    onRecording: () => session.log.push("started"),
    onTime: time => session.times.push(time),
    onComplete: (take, notice) => session.completions.push({ take, notice }),
    onError: message => session.errors.push(message),
  });
  t.after(() => session.engine.dispose());
  return session;
}

test("permission precedes the audible backing and the encoder, only the backing is monitored", async t => {
  const s = browser(t);
  assert.ok(isGuitarRecordingSupported());
  const start = s.engine.start(options);
  await Promise.resolve();
  assert.deepEqual(s.graph, []);
  assert.deepEqual(s.src, [options.backingUrl, "anonymous"]);
  assert.deepEqual(s.log, [["play", 0], "pause"]);
  assert.deepEqual(s.constraints, { audio: { deviceId: { exact: "interface" }, echoCancellation: false,
    noiseSuppression: false, autoGainControl: false }, video: false });
  s.permission.resolve(s.mic);
  await start;
  assert.deepEqual(s.log.slice(2), ["record", ["play", 0], "started"]);
  assert.equal(s.audio.playbackRate, 0.75);
  assert.equal(s.audio.preservesPitch, true);
  assert.deepEqual(s.graph, [
    ["backing", "gain0"], ["gain0", "speakers"], ["gain1", "encoder"],
    ["mic", "gain1"], ["gain0", "alignment"], ["alignment", "gain1"],
  ]);
  assert.equal(s.gains[0].gain.value, 0.8);
  assert.equal(s.gains[1].gain.value, 0.5);
  s.audio.currentTime = 12.5;
  s.frame();
  assert.deepEqual(s.times, [0, 12500]);
  s.engine.stop();
  s.engine.stop();
  assert.equal(s.completions.length, 1);
  assert.equal(s.frame, undefined);
  const { take, notice } = s.completions[0];
  assert.equal(notice, undefined);
  assert.equal(take.extension, "webm"); // the actual chunks take precedence over the requested MP4
  assert.equal(take.blob.type, "audio/webm;codecs=opus");
  assert.equal(await take.blob.text(), "mixed sound");
  assert.equal(s.context.state, "closed");
  assert.equal(s.mic.track.stops, 1);
  assert.equal(s.mixed.track.stops, 1);
});

test("a permission grant after cancel immediately releases the device and never starts a take", async t => {
  const s = browser(t);
  const start = s.engine.start(options);
  s.engine.dispose();
  s.permission.resolve(s.mic);
  await start;
  assert.deepEqual(s.graph, []);
  assert.equal(s.mic.track.stops, 1);
  assert.equal(s.context.state, "closed");
  assert.deepEqual(s.errors, []);
  assert.deepEqual(s.completions, []);
});

test("a blocked or CORS-denied backing also releases a later permission grant", async t => {
  const s = browser(t, { brokenPlay: 1 });
  await s.engine.start(options);
  s.permission.resolve(s.mic);
  await Promise.resolve();
  assert.match(s.errors[0], /backing/i);
  assert.deepEqual(s.graph, []);
  assert.equal(s.mic.track.stops, 1);
  assert.equal(s.context.state, "closed");
});

test("denied permission never produces a mix", async t => {
  const s = browser(t);
  const start = s.engine.start(options);
  s.permission.reject(new DOMException("Denied", "NotAllowedError"));
  await start;
  assert.match(s.errors[0], /autorisez/i);
  assert.deepEqual(s.completions, []);
  assert.deepEqual(s.graph, []);
  assert.equal(s.context.state, "closed");
});

test("failed final playback cleans up the encoder and the microphone", async t => {
  const s = browser(t, { brokenPlay: 2 });
  s.permission.resolve(s.mic);
  await s.engine.start(options);
  assert.equal(s.errors.length, 1);
  assert.deepEqual(s.completions, []);
  assert.equal(s.mic.track.stops, 1);
  assert.equal(s.mixed.track.stops, 1);
  assert.equal(s.context.state, "closed");
});

test("natural ending flushes the measured output latency, capped at half a second", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const s = browser(t, { outputLatency: 5, exportedType: "audio/mp4" });
  s.permission.resolve(s.mic);
  await s.engine.start(options);
  assert.equal(s.delay.delayTime.value, 0.5);
  s.audio.onended();
  t.mock.timers.tick(499);
  assert.equal(s.mic.track.stops, 0);
  assert.deepEqual(s.completions, []);
  t.mock.timers.tick(1);
  assert.equal(s.mic.track.stops, 1);
  assert.equal(s.completions[0].take.extension, "m4a");
});

test("an interrupted take releases input immediately and delivers the partial mix", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const s = browser(t, { outputLatency: 0.1 });
  s.permission.resolve(s.mic);
  await s.engine.start(options);
  s.mic.track.onended();
  assert.equal(s.mic.track.stops, 1);
  t.mock.timers.tick(100);
  assert.match(s.completions[0].notice, /déconnectée/);
  assert.equal(s.completions[0].take.extension, "webm");
});

test("an empty encoder result reports an error without offering a broken download", async t => {
  const s = browser(t, { exportedType: "" });
  s.permission.resolve(s.mic);
  await s.engine.start(options);
  s.engine.stop();
  assert.deepEqual(s.completions, []);
  assert.match(s.errors[0], /fichier audio/);
  assert.equal(s.mic.track.stops, 1);
  assert.equal(s.mixed.track.stops, 1);
});
