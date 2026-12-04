/** Minimal Web Audio clock for the sampled instrument tests. */
export function sampleTestContext(t) {
  const voices = [], requests = [];
  t.mock.method(globalThis, "fetch", async url => {
    requests.push(url);
    return { ok: true, arrayBuffer: async () => url };
  });
  const original = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "AudioContext", original);
    else delete globalThis.AudioContext;
  });
  globalThis.AudioContext = class {
    state = "running";
    currentTime = 10;
    destination = {};
    close() { this.state = "closed"; return Promise.resolve(); }
    async decodeAudioData(url) { return { url, duration: 3.6 }; }
    createBufferSource() {
      const voice = {
        playbackRate: {},
        connect(gain) { this.gain = gain.gain; },
        disconnect() { this.disconnected = true; },
        start(time) { this.startTime = time; },
        stop(time) { this.stopTime = time; },
      };
      voices.push(voice);
      return voice;
    }
    createGain() {
      return {
        gain: {
          setValueAtTime(value) { this.value = value; },
          cancelScheduledValues() {},
          linearRampToValueAtTime() {},
        },
        connect() {}, disconnect() {},
      };
    }
  };
  return { voices, requests };
}
