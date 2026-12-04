"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { BackingTrack } from "@/domain/music/backingTracks";
import { useAudioPause } from "@/features/audio/useAudioPause";
import { formatTrackTime } from "../formatTrackTime";
import { PlayerDialog } from "../PlayerDialog";
import { GuitarTakeRecorder, isGuitarRecordingSupported, type GuitarTake } from "./GuitarTakeRecorder";
import { saveGuitarMix } from "./saveGuitarMix";
import styles from "./GuitarTakePanel.module.css";

type Phase = "preparing" | "recording" | "stopping";
type Props = {
  track: BackingTrack;
  fullscreen?: boolean;
  playbackRate: number;
  volume: number;
  playerPlaying: boolean;
  onBegin(): void;
  onTransportChange(timeMs: number | null): void;
};

const subscribeToBrowser = () => () => {};
const serverSupport = () => null;

function inputError(error: unknown) {
  if (error instanceof Error && error.name === "NotAllowedError")
    return "Accès au micro refusé. Autorisez FretLab à utiliser le micro pour identifier vos entrées audio.";
  if (error instanceof Error && error.name === "NotFoundError")
    return "Aucune entrée audio détectée. Branchez un microphone ou une carte son.";
  return "Impossible d’identifier les entrées audio. Vérifiez le branchement et les autorisations du microphone.";
}

export function GuitarTakePanel({ track, fullscreen = false, playbackRate, volume, playerPlaying, onBegin, onTransportChange }: Props) {
  const id = useId();
  const supported = useSyncExternalStore<boolean | null>(subscribeToBrowser, isGuitarRecordingSupported, serverSupport);
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const [identifying, setIdentifying] = useState(false);
  const [phase, setPhase] = useState<Phase | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [take, setTake] = useState<(GuitarTake & { url: string }) | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const preview = useRef<HTMLAudioElement>(null);
  const attachPreview = useCallback((element: HTMLAudioElement | null) => {
    // A detached audio element can keep playing when switching layouts.
    preview.current?.pause();
    preview.current = element;
  }, []);
  const current = useRef<{ engine: GuitarTakeRecorder; phase: Phase } | null>(null);
  const probe = useRef<{ stream?: MediaStream } | null>(null);
  const listRequest = useRef<symbol | null>(null);
  const mixUrl = useRef("");
  const savingUrl = useRef("");

  // A take can finish on either side of a fullscreen transition.
  if (!fullscreen && dialogOpen) setDialogOpen(false);

  const refreshInputs = useCallback(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const request = Symbol();
    listRequest.current = request;
    return navigator.mediaDevices.enumerateDevices().then(devices => {
      if (request === listRequest.current) {
        setInputs(devices.filter(d => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default"));
      }
    }).catch(() => { /* The system default remains usable when device enumeration is restricted. */ });
  }, []);

  const cancelProbe = useCallback(() => {
    probe.current?.stream?.getTracks().forEach(t => t.stop());
    probe.current = null;
  }, []);

  useEffect(() => {
    void refreshInputs();
    const devices = navigator.mediaDevices;
    devices?.addEventListener?.("devicechange", refreshInputs);
    return () => {
      devices?.removeEventListener?.("devicechange", refreshInputs);
      listRequest.current = null;
      cancelProbe();
      current.current?.engine.dispose();
      current.current = null;
      onTransportChange(null);
      if (mixUrl.current) URL.revokeObjectURL(mixUrl.current);
      mixUrl.current = "";
      savingUrl.current = "";
    };
  }, [cancelProbe, onTransportChange, refreshInputs]);

  const stop = useCallback(() => {
    const session = current.current;
    if (!session || session.phase === "stopping") return;
    if (session.phase === "preparing") {
      session.engine.dispose();
      current.current = null;
      setPhase(null);
      onTransportChange(null);
      return;
    }
    session.phase = "stopping";
    setPhase("stopping");
    session.engine.stop();
  }, [onTransportChange]);

  const onBackground = useCallback(() => {
    preview.current?.pause();
    cancelProbe();
    setIdentifying(false);
    stop();
  }, [cancelProbe, stop]);
  useAudioPause(onBackground);
  useEffect(() => {
    if (playerPlaying) preview.current?.pause();
  }, [playerPlaying]);

  async function identifyInputs() {
    if (probe.current || current.current) return;
    const request: { stream?: MediaStream } = {};
    probe.current = request;
    setIdentifying(true);
    setError("");
    setMessage("");
    try {
      // Some browsers reveal device names only while microphone permission is active.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (probe.current !== request) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }
      request.stream = stream;
      await refreshInputs();
    } catch (reason) {
      if (probe.current === request) setError(inputError(reason));
    } finally {
      if (probe.current === request) {
        cancelProbe();
        setIdentifying(false);
      }
    }
  }

  function record() {
    if (current.current || probe.current || savingUrl.current) return;
    setDialogOpen(false);
    preview.current?.pause();
    onBegin();
    setMessage("");
    setError("");
    setSeconds(0);
    const engine = new GuitarTakeRecorder({
      onRecording() {
        const session = current.current;
        if (session?.engine !== engine) return;
        session.phase = "recording";
        setPhase("recording");
        void refreshInputs();
      },
      onTime(timeMs) {
        if (current.current?.engine !== engine) return;
        setSeconds(Math.floor(timeMs / playbackRate / 1000));
        onTransportChange(timeMs);
      },
      onComplete(result, notice) {
        if (current.current?.engine !== engine) return;
        const url = URL.createObjectURL(result.blob);
        if (mixUrl.current) URL.revokeObjectURL(mixUrl.current);
        mixUrl.current = url;
        setTake({ ...result, url });
        setMessage(notice || "Prise prête à écouter.");
        finish();
      },
      onError(detail) {
        if (current.current?.engine !== engine) return;
        setError(detail);
        finish();
      },
    });
    function finish() {
      current.current = null;
      setPhase(null);
      onTransportChange(null);
      setDialogOpen(true);
    }
    current.current = { engine, phase: "preparing" };
    setPhase("preparing");
    onTransportChange(0);
    void engine.start({ backingUrl: track.audio.backingUrl, playbackRate, volume, deviceId: deviceId || undefined });
  }

  async function download() {
    if (!take || savingUrl.current) return;
    savingUrl.current = take.url;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const started = await saveGuitarMix(take.blob, `${track.slug}-prise-guitare.${take.extension}`, take.url);
      if (started && savingUrl.current === take.url) setMessage("Mix exporté.");
    } catch {
      if (savingUrl.current === take.url) setError("Impossible d’enregistrer le fichier. Votre prise reste disponible ici.");
    } finally {
      if (savingUrl.current === take.url) {
        savingUrl.current = "";
        setSaving(false);
      }
    }
  }

  const missingInput = !!deviceId && !inputs.some(input => input.deviceId === deviceId);
  const action = phase === "preparing" ? "Annuler la préparation" : phase === "recording" ? "Arrêter la prise"
    : phase === "stopping" ? "Finalisation…" : take ? "Refaire une prise" : "Enregistrer une prise";
  const timer = <span role="timer" aria-label="Durée de la prise" className={styles.timer}>{formatTrackTime(seconds * 1000)}</span>;
  const result = <>
    <p className={styles.status} role="status">{phase === "preparing" ? "Préparation du backing et de l’entrée audio…"
      : phase === "recording" ? "Enregistrement en cours" : message}</p>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {take && !phase && <div className={styles.mix}>
      <h4>Votre mix</h4>
      <audio ref={attachPreview} src={take.url} controls preload="metadata" aria-label="Écouter le mix guitare et backing" onPlay={onBegin} />
      <button type="button" disabled={saving} onClick={download}>{saving ? "Export en cours…" : "Télécharger le mix"}</button>
      <p className={styles.hint}>Téléchargez la prise pour la garder après avoir quitté la page ou enregistré une nouvelle prise.</p>
    </div>}
  </>;
  const controls = <>
    {fullscreen && result}
    <p className={styles.hint}>La prise démarre au début du backing, à la vitesse choisie. Au micro, utilisez un casque pour éviter de capter aussi l’accompagnement.</p>
    {supported === false ? <p role="status">L’enregistrement nécessite un navigateur compatible et une connexion HTTPS ou localhost.</p> : <>
      <label htmlFor={`${id}-input`}>Entrée audio</label>
      <div className={styles.inputRow}>
        <select id={`${id}-input`} disabled={!!phase || identifying} value={deviceId} onChange={event => setDeviceId(event.currentTarget.value)}>
          <option value="">Entrée par défaut de l’appareil</option>
          {inputs.map((input, index) => <option key={input.deviceId} value={input.deviceId}>{input.label || `Entrée audio ${index + 1}`}</option>)}
          {missingInput && <option value={deviceId}>Entrée indisponible</option>}
        </select>
        <button type="button" disabled={!!phase || !supported} onClick={identifying
          ? () => { cancelProbe(); setIdentifying(false); } : identifyInputs}>
          {identifying ? "Annuler la détection" : "Identifier les entrées"}
        </button>
      </div>
      <div className={styles.actionRow}>
        <button type="button" className={styles.record} onClick={phase ? stop : record}
          disabled={!supported || identifying || saving || phase === "stopping" || (!phase && missingInput)}>
          <span className={phase === "recording" ? styles.stopMark : styles.recordMark} aria-hidden="true" />
          {action}
        </button>
        {phase === "recording" && timer}
      </div>
      {!fullscreen && result}
    </>}
  </>;

  if (!fullscreen) return <section className={styles.panel} aria-labelledby={`${id}-heading`}>
    <h3 id={`${id}-heading`}>Prise guitare</h3>
    {controls}
  </section>;

  return <>
    <button type="button" className={styles.trigger} aria-label={phase ? action : "Prise guitare"}
      aria-haspopup={phase ? undefined : "dialog"} disabled={phase === "stopping"}
      title={phase ? action : "Enregistrer ou écouter une prise guitare"}
      onClick={phase ? stop : () => setDialogOpen(true)}>
      <span className={phase ? styles.stopMark : styles.recordMark} aria-hidden="true" />
      {phase === "recording" ? timer : phase === "preparing" ? "Annuler" : phase ? "…" : "Prise"}
    </button>
    {dialogOpen && <PlayerDialog title="Prise guitare" closeLabel="Fermer la prise" placement="center" onDismiss={() => {
      preview.current?.pause();
      cancelProbe();
      setIdentifying(false);
      setDialogOpen(false);
    }}>
      <div className={styles.compact}>{controls}</div>
    </PlayerDialog>}
  </>;
}
