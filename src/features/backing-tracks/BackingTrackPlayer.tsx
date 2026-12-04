"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { FullscreenButton } from "@/components/FullscreenButton";
import { useWorkspaceFullscreen } from "@/components/useWorkspaceFullscreen";
import { chordsAt, validAudioUrl, type BackingTrack } from "@/domain/music/backingTracks";
import { playbackChords } from "@/domain/music/chordChart";
import { isChord } from "@/domain/music/chords";
import { parseChordName } from "@/domain/music/query";
import { useAudioPause } from "@/features/audio/useAudioPause";
import { ChordDiagramButton } from "@/features/chords/components/ChordDiagramButton";
import { ChordChart } from "./ChordChart";
import { PlayerSettingsButton, ViewButton } from "./PlayerButtons";
import { GuitarTakePanel } from "./recording/GuitarTakePanel";
import { MAX_PLAYBACK_RATE, MIN_PLAYBACK_RATE, TrackTransport } from "./TrackTransport";
import { formatTrackTempo } from "./formatTempo";
import { formatTrackTime } from "./formatTrackTime";
import styles from "./backingTracks.module.css";

const BackingChordPositions = dynamic(() => import("./BackingChordPositions"), {
  loading: () => <p role="status">Chargement du diagramme…</p>,
});

export function BackingTrackPlayer({ track, showTrackInfo = true }: { track: BackingTrack; showTrackInfo?: boolean }) {
  const id = useId();
  const fullscreen = useWorkspaceFullscreen({ orientationOnPhone: "portrait" });
  const { ref: workspace, active: expanded } = fullscreen;
  const backing = useRef<HTMLAudioElement>(null), example = useRef<HTMLAudioElement>(null);
  const transport = useRef<TrackTransport | null>(null);
  const [state, setState] = useState({ time: 0, logicalTime: 0, playing: false, mode: "BACKING", ready: false, example: false, message: "", playbackRate: 1 });
  const [volume, setVolume] = useState(1);
  const [takeTime, setTakeTime] = useState<number | null>(null);
  const [showChart, setShowChart] = useState(false);
  const timeline = useMemo(() => playbackChords(track), [track]);
  const refresh = useCallback(() => {
    const player = transport.current;
    if (!player) return;
    player.tick();
    const next = { time: player.timeMs, logicalTime: player.logicalTimeMs, playing: player.playing, mode: player.mode, ready: player.ready, example: player.exampleAvailable && (example.current?.readyState ?? 0) >= 1, message: player.message, playbackRate: player.playbackRate };
    setState(previous => Object.keys(next).every(key => previous[key as keyof typeof previous] === next[key as keyof typeof next]) ? previous : next);
  }, []);
  const pause = useCallback(() => { transport.current?.pause(); refresh(); }, [refresh]);
  useAudioPause(pause);
  useEffect(() => {
    const a = backing.current!, b = example.current!;
    const player = new TrackTransport(track, a, b);
    transport.current = player;
    let frame = 0;
    const update = () => { refresh(); frame = player.playing ? requestAnimationFrame(update) : 0; };
    const changed = () => {
      refresh();
      if (player.playing && !frame) frame = requestAnimationFrame(update);
      else if (!player.playing && frame) { cancelAnimationFrame(frame); frame = 0; }
    };
    const ended = (event: Event) => { if (event.target === (player.mode === "BACKING" ? a : b)) { player.pause(); refresh(); } };
    const failBacking = () => { void player.failed("BACKING").then(refresh); };
    const failExample = () => { void player.failed("EXAMPLE").then(refresh); };
    a.addEventListener("error", failBacking); b.addEventListener("error", failExample);
    a.addEventListener("ended", ended); b.addEventListener("ended", ended);
    const events = ["loadedmetadata", "durationchange", "ratechange", "seeking", "seeked", "timeupdate", "play", "pause", "waiting", "playing"];
    for (const audio of [a, b]) for (const event of events) audio.addEventListener(event, changed);
    a.src = track.audio.backingUrl;
    if (validAudioUrl(track.audio.exampleUrl)) b.src = track.audio.exampleUrl;
    else if (track.audio.exampleUrl) player.message = "URL de l’exemple invalide. Le backing reste disponible.";
    frame = requestAnimationFrame(update);
    return () => {
      cancelAnimationFrame(frame); player.dispose(); transport.current = null;
      a.removeEventListener("error", failBacking); b.removeEventListener("error", failExample);
      a.removeEventListener("ended", ended); b.removeEventListener("ended", ended);
      for (const audio of [a, b]) for (const event of events) audio.removeEventListener(event, changed);
      for (const audio of [a, b]) { audio.removeAttribute("src"); audio.load(); }
    };
  }, [track, refresh]);
  function changeSpeed(rate: number) {
    transport.current?.setPlaybackRate(rate);
    refresh();
  }
  const speedPercent = Math.round(state.playbackRate * 100);
  const playingTempo = formatTrackTempo(track.bpm * state.playbackRate);
  const taking = takeTime !== null;
  const displayTime = takeTime ?? state.time;
  const musicTime = takeTime ?? state.logicalTime;
  const chords = chordsAt(timeline, musicTime);
  const canShowDiagrams = !taking && !state.playing;
  const exampleOn = !taking && state.mode === "EXAMPLE";
  const settings = <fieldset className={styles.playbackSettings} disabled={taking}>
    <legend className="sr-only">Lecture de l’accompagnement</legend>
    <div className={styles.speedReadout}>
      <label htmlFor={`${id}-speed`}>Vitesse de lecture</label>
      <span>{speedPercent} % · {playingTempo}</span>
    </div>
    <div className={styles.speedInput}>
      <input id={`${id}-speed`} type="range" min={MIN_PLAYBACK_RATE * 100} max={MAX_PLAYBACK_RATE * 100}
        step="5" value={speedPercent} aria-valuetext={`${speedPercent} %, ${playingTempo}`}
        onChange={event => changeSpeed(event.currentTarget.valueAsNumber / 100)} />
      <button type="button" className={styles.resetSpeed} disabled={state.playbackRate === 1}
        onClick={() => changeSpeed(1)}>Tempo d’origine</button>
    </div>
    <div className={styles.speedReadout}>
      <label htmlFor={`${id}-volume`}>Volume</label>
      <span>{Math.round(volume * 100)} %</span>
    </div>
    <input id={`${id}-volume`} type="range" min="0" max="1" step="0.01" value={volume}
      aria-valuetext={`${Math.round(volume * 100)} %`}
      onChange={e => { const v = e.target.valueAsNumber; setVolume(v); transport.current?.volume(v); }} />
  </fieldset>;

  function togglePlay() {
    const player = transport.current;
    if (!player) return;
    if (!player.active.paused && !player.active.ended) return pause();
    if (player.active.ended || player.timeMs >= track.durationMs) player.seek(0);
    void player.play().then(refresh);
    refresh();
  }

  return <section ref={workspace} className={`${styles.player} ${expanded ? styles.expanded : ""}`} aria-label={`Lecteur : ${track.title}`}>
    <audio ref={backing} preload="metadata" /><audio ref={example} preload="metadata" />
    {showTrackInfo && !expanded && <>
      <p className="eyebrow">{track.style ?? "ACCOMPAGNEMENT"}</p>
      <h2>{track.title}</h2><p className={styles.meta}>{track.key} · {formatTrackTempo(track.bpm)} · {!taking && state.mode === "EXAMPLE" ? "Exemple complet" : "Backing sans lead"}</p>
    </>}
    <div className={styles.playerHeader}>
      {expanded ? <div className={styles.nowPlaying}>
        <h2>{track.title}</h2>
        <p>{track.key} · {playingTempo} · {speedPercent} %</p>
      </div> : track.chart && <div className={styles.viewSwitch} role="group" aria-label="Affichage des accords">
        <button type="button" aria-pressed={!showChart} onClick={() => setShowChart(false)}>Accord en cours</button>
        <button type="button" aria-pressed={showChart} onClick={() => setShowChart(true)}>Grille complète</button>
      </div>}
      <FullscreenButton workspace={fullscreen} />
    </div>
    {showChart && track.chart
      ? <ChordChart track={track} timeMs={musicTime} playing={taking || state.playing} allowDiagrams={canShowDiagrams} expanded={expanded} />
      : <div className={styles.chord} aria-live="polite" aria-atomic="true">
          {track.chordTimeline.length === 0 ? <span className={styles.noChords}>Accords non disponibles</span> : chords.current && <>
            <span>Accord courant</span>
            {canShowDiagrams && (isChord(chords.current.symbol) || parseChordName(chords.current.symbol))
              ? <ChordDiagramButton key={chords.current.symbol} name={chords.current.symbol} className={styles.chordButton}>
                  <BackingChordPositions symbol={chords.current.symbol} />
                </ChordDiagramButton>
              : <strong>{chords.current.symbol}</strong>}
            {chords.next && <p>Suivant : <b>{chords.next.symbol}</b></p>}
          </>}
        </div>}
    <div className={styles.seek}>
      <label className={expanded ? "sr-only" : undefined} htmlFor={`${id}-seek`}>Position dans le morceau</label>
      <input id={`${id}-seek`} type="range" min="0" max={track.durationMs} step="100" value={displayTime} disabled={taking || !state.ready} aria-valuetext={formatTrackTime(displayTime)} onChange={e => { transport.current?.seek(Number(e.target.value)); refresh(); }} />
      <div className={styles.times}><span>{formatTrackTime(displayTime)}</span><span>{formatTrackTime(track.durationMs)}</span></div>
    </div>
    <p role="status" className={styles.message}>{state.message}</p>
    <div className={styles.toolbar}>
      <div className={styles.controls}>
        <button type="button" className={`${styles.tool} ${styles.play}`} aria-label={state.playing ? "Mettre en pause" : "Lire"} disabled={taking || !state.ready} onClick={togglePlay}>
          <span aria-hidden="true">{state.playing ? "Ⅱ" : "▶"}</span> {state.playing ? "Pause" : expanded ? "Lire" : "Play"}
        </button>
        {track.audio.exampleUrl ? <button type="button" className={styles.tool} aria-pressed={exampleOn}
          aria-label={`Exemple ${exampleOn ? "ON" : "OFF"}`} disabled={taking || !state.example}
          onClick={() => { void transport.current?.switchMode(exampleOn ? "BACKING" : "EXAMPLE").then(refresh); refresh(); }}>
          {expanded && <span className={styles.switch} aria-hidden="true" />}
          Exemple{!expanded && (exampleOn ? " ON" : " OFF")}
        </button> : !expanded && <Link className={styles.contribute} href={`/backing-tracks/${encodeURIComponent(track.slug)}/submit-example/`} lang="en">Example not available · Send yours</Link>}
      </div>
      {!expanded && !taking && <p className={styles.help} role="status">{state.playing ? "Lecture en cours" : "Lecture en pause"} · {exampleOn ? "Version complète" : "À vous de jouer le lead"}</p>}
      {expanded ? track.chart && <ViewButton showChart={showChart} onClick={() => setShowChart(value => !value)} /> : settings}
      <GuitarTakePanel track={track} volume={volume} playbackRate={state.playbackRate} fullscreen={expanded}
        playerPlaying={state.playing} onBegin={pause} onTransportChange={setTakeTime} />
      {expanded && <PlayerSettingsButton disabled={taking}>{settings}</PlayerSettingsButton>}
    </div>
  </section>;
}
