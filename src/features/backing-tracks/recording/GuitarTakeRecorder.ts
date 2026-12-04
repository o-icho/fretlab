import { validAudioUrl } from "../../../domain/music/backingTracks.ts";
import { musicalAudioConstraints } from "../../tuner/audio/constraints.ts";
import { MAX_PLAYBACK_RATE, MIN_PLAYBACK_RATE } from "../TrackTransport.ts";

export type GuitarTake = { blob: Blob; extension: string };
type Options = { backingUrl: string; playbackRate: number; volume: number; deviceId?: string };
type Callbacks = {
  onRecording(): void;
  onTime(timeMs: number): void;
  onComplete(take: GuitarTake, notice?: string): void;
  onError(message: string): void;
};

const formats: Record<string, string> = {
  "audio/webm": "webm", "audio/mp4": "m4a", "audio/ogg": "ogg",
  "audio/aac": "aac", "audio/mpeg": "mp3", "audio/wav": "wav",
};
const preferredFormats = ["audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];
const backingError = "Le backing ne peut pas être enregistré. Vérifiez le fichier audio et, pour une piste distante, son autorisation de partage (CORS).";

export function isGuitarRecordingSupported(): boolean {
  return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia
    && typeof AudioContext !== "undefined" && typeof MediaRecorder !== "undefined";
}

function inputError(error: unknown) {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Autorisez l’accès à l’entrée audio dans les paramètres de votre navigateur ou de l’application.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Cette entrée audio est introuvable. Vérifiez son branchement ou choisissez une autre entrée.";
  return "L’entrée audio est indisponible. Vérifiez son branchement et les applications qui l’utilisent.";
}

/** Owns one take, including its dedicated media element and the microphone permission request. */
export class GuitarTakeRecorder {
  private callbacks: Callbacks;
  private phase: "idle" | "preparing" | "recording" | "finishing" | "done" = "idle";
  private context?: AudioContext;
  private backing?: HTMLAudioElement;
  private input?: MediaStream;
  private mixed?: MediaStream;
  private recorder?: MediaRecorder;
  private chunks: Blob[] = [];
  private timer?: ReturnType<typeof setTimeout>;
  private frame?: number;
  private delaySeconds = 0;
  private notice?: string;

  constructor(callbacks: Callbacks) { this.callbacks = callbacks; }

  async start(options: Options): Promise<void> {
    if (this.phase !== "idle") return;
    this.phase = "preparing";
    try {
      if (!isGuitarRecordingSupported()) throw new Error("L’enregistrement nécessite un navigateur compatible en HTTPS ou sur localhost.");
      if (!validAudioUrl(options.backingUrl)) throw new Error(backingError);
      const context = this.context = new AudioContext({ latencyHint: "interactive" });
      const backing = this.backing = new Audio();
      // Start both playback APIs inside the click, even when microphone permission takes a while.
      // This source has no output connection until the take is ready.
      const music = context.createMediaElementSource(backing);
      backing.crossOrigin = "anonymous";
      backing.preload = "auto";
      backing.src = options.backingUrl;
      backing.defaultPlaybackRate = Math.min(MAX_PLAYBACK_RATE, Math.max(MIN_PLAYBACK_RATE, options.playbackRate));
      backing.playbackRate = backing.defaultPlaybackRate;
      backing.preservesPitch = true;
      const resumed = context.resume();
      this.timer = setTimeout(() => this.fail("Le chargement du backing a expiré. Vérifiez votre connexion et réessayez."), 45_000);
      const primed = backing.play().then(() => {
        if (this.phase !== "preparing") return;
        backing.pause();
        backing.currentTime = 0;
      }, () => { throw new Error(backingError); });
      const outputReady = Promise.all([resumed, primed]).then(() => clearTimeout(this.timer));
      const constraints = musicalAudioConstraints(navigator.mediaDevices.getSupportedConstraints?.() ?? {});
      if (options.deviceId) constraints.deviceId = { exact: options.deviceId };
      const capture = navigator.mediaDevices.getUserMedia({ audio: constraints, video: false }).then(stream => {
        if (this.phase === "preparing") this.input = stream;
        else for (const track of stream.getTracks()) track.stop();
      }, (error: unknown) => { throw new Error(inputError(error)); });
      await Promise.all([outputReady, capture]);
      if (this.phase !== "preparing") return;
      if (context.state !== "running") throw new Error("La sortie audio est suspendue. Relancez la prise.");
      const stream = this.input!;
      const inputTrack = stream.getAudioTracks()[0];
      if (!inputTrack || inputTrack.readyState !== "live") throw new Error("L’entrée audio a été déconnectée.");

      const monitor = context.createGain();
      monitor.gain.value = Math.max(0, Math.min(1, options.volume));
      music.connect(monitor);
      monitor.connect(context.destination);
      const mix = context.createMediaStreamDestination();
      this.mixed = mix.stream;
      // Two full-scale signals can sum to twice the encoder's maximum amplitude.
      const mixGain = context.createGain();
      mixGain.gain.value = 0.5;
      mixGain.connect(mix);
      context.createMediaStreamSource(stream).connect(mixGain);
      // Only delay the recorded backing, so it matches what the guitarist heard at the output.
      // Latencies are measured in real seconds, independent of the playback speed.
      const settings: MediaTrackSettings & { latency?: number } = inputTrack.getSettings();
      this.delaySeconds = Math.min(0.5, Math.max(0, (context.baseLatency || 0)
        + (context.outputLatency || 0) + (settings.latency || 0)));
      const aligned = context.createDelay(0.5);
      aligned.delayTime.value = this.delaySeconds;
      monitor.connect(aligned);
      aligned.connect(mixGain);

      const mimeType = preferredFormats.find(type => MediaRecorder.isTypeSupported(type));
      const recorder = this.recorder = new MediaRecorder(mix.stream, { mimeType, audioBitsPerSecond: 192_000 });
      recorder.ondataavailable = event => { if (event.data.size) this.chunks.push(event.data); };
      recorder.onstop = () => this.complete();
      recorder.onerror = () => this.fail("L’encodage du mix a échoué. Réessayez avec une nouvelle prise.");
      recorder.start(1000);
      // The encoder is ready before the first note. Permission and initial buffering are excluded.
      this.timer = setTimeout(() => this.fail("Le backing n’a pas pu démarrer. Relancez la prise."), 15_000);
      await backing.play().catch(() => { throw new Error("La lecture du backing a échoué. Vérifiez la sortie audio et relancez la prise."); });
      if (this.phase !== "preparing") return;
      clearTimeout(this.timer);
      this.phase = "recording";
      backing.onended = () => this.finish(true);
      backing.onerror = backing.onwaiting = () => this.finish(false, "Le backing a été interrompu. La partie enregistrée est disponible.");
      inputTrack.onended = () => this.finish(false, "L’entrée audio a été déconnectée. La partie enregistrée est disponible.");
      context.onstatechange = () => {
        if (context.state !== "running") this.finish(false, "L’audio a été interrompu. La partie enregistrée est disponible.");
      };
      this.callbacks.onRecording();
      // Follow the same media clock as the player, even for short measures at 2×.
      const follow = () => {
        if (this.phase !== "recording") return;
        this.frame = requestAnimationFrame(follow);
        this.callbacks.onTime(backing.currentTime * 1000);
      };
      follow();
      if (backing.ended) this.finish(true);
    } catch (error) {
      this.fail(error instanceof Error ? error.message : "Impossible de démarrer la prise.");
    }
  }

  stop() {
    if (this.phase === "finishing") this.releaseInput();
    else this.finish(false);
  }

  private finish(naturalEnd: boolean, notice?: string) {
    if (this.phase !== "recording") return;
    this.phase = "finishing";
    this.notice = notice;
    this.backing!.pause();
    if (!naturalEnd) this.releaseInput();
    const stopEncoder = () => {
      this.releaseInput();
      if (this.recorder?.state === "recording") this.recorder.stop();
    };
    // Let the last delayed backing samples reach the encoder.
    if (this.delaySeconds > 0 && this.context?.state === "running") {
      this.timer = setTimeout(stopEncoder, Math.ceil(this.delaySeconds * 1000));
    } else stopEncoder();
  }

  private complete() {
    if (this.phase === "done") return;
    const type = this.chunks.find(part => part.type)?.type || this.recorder?.mimeType || "";
    const container = type.split(";")[0].toLowerCase().replace(/^video\//, "audio/");
    const extension = formats[container];
    if (!this.chunks.length || !extension) {
      this.fail("Le navigateur n’a pas produit de fichier audio exploitable. Relancez la prise.");
      return;
    }
    const take = { blob: new Blob(this.chunks, { type }), extension };
    this.dispose();
    this.callbacks.onComplete(take, this.notice);
  }

  private fail(message: string) {
    if (this.phase === "done") return;
    this.dispose();
    this.callbacks.onError(message);
  }

  private releaseInput() {
    for (const track of this.input?.getTracks() ?? []) {
      track.onended = null;
      track.stop();
    }
    this.input = undefined;
  }

  dispose() {
    if (this.phase === "done") return;
    this.phase = "done";
    clearTimeout(this.timer);
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    if (this.recorder) {
      this.recorder.ondataavailable = this.recorder.onerror = this.recorder.onstop = null;
      if (this.recorder.state !== "inactive") this.recorder.stop();
      this.recorder = undefined;
    }
    this.releaseInput();
    for (const track of this.mixed?.getTracks() ?? []) track.stop();
    this.mixed = undefined;
    if (this.backing) {
      this.backing.onended = this.backing.onwaiting = this.backing.onerror = null;
      this.backing.pause();
      this.backing.removeAttribute("src");
      this.backing.load();
      this.backing = undefined;
    }
    if (this.context) {
      this.context.onstatechange = null;
      void this.context.close().catch(() => {});
      this.context = undefined;
    }
    this.chunks = [];
  }
}
