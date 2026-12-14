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
import { styleLabel } from "./filterConfig";
import { formatTrackTime } from "./formatTrackTime";
import styles from "./backingTracks.module.css";

const BackingChordPositions = dynamic(() => import("./BackingChordPositions"), {
  loading: () => <p role="status">Chargement du diagramme…</p>,
});

const LeadTabViewer = dynamic(() => import("./LeadTabViewer"), {
  loading: () => <p role="status">Chargement de la tablature…</p>,
});

export function BackingTrackPlayer({ track, showTrackInfo = true, leadUrl }: { track: BackingTrack; showTrackInfo?: boolean; leadUrl?: string }) {
  const id = useId();
  const fullscreen = useWorkspaceFullscreen({ orientationOnPhone: "portrait" });
  const { ref: workspace, active: expanded } = fullscreen;
  const backing = useRef<HTMLAudioElement>(null), example = useRef<HTMLAudioElement>(null);
  const transport = useRef<TrackTransport | null>(null);
  const [state, setState] = useState({ time: 0, logicalTime: 0, playing: false, mode: "BACKING", ready: false, example: false, message: "", playbackRate: 1 });
  const [volume, setVolume] = useState(1);
  const [takeTime, setTakeTime] = useState<number | null>(null);
  const [view, setView] = useState<"chord" | "chart" | "tab">("chord");
  const timeline = useMemo(() => playbackChords(track), [track]);
  const firstChordIndex = useMemo(() => timeline.findIndex(chord => chord.symbol !== "N.C."), [timeline]);
  const refresh = useCallback(() => {
    const player = transport.current;
    if (!player) return;
    player.tick();
    const next = { time: player.timeMs, logicalTime: player.logicalTimeMs, playing: player.playing, mode: player.mode, ready: player.ready, example: player.exampleAvailable && (example.current?.readyState ?? 0) >= 1, message: player.message, playbackRate: player.playbackRate };
    setState(previous => Object.keys(next).every(key => previous[key as keyof typeof previous] === next[key as keyof typeof next]) ? previous : next);
  }, []);
  const pause = useCallback(() => { transport.current?.pause(); refresh(); }, [refresh]);
  const seekTo = useCallback((ms: number) => { transport.current?.seek(ms); refresh(); }, [refresh]);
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
  const beforeFirst = firstChordIndex >= 0 && musicTime < timeline[firstChordIndex].startMs;
  const current = beforeFirst ? timeline[firstChordIndex] : chords.current;
  const nextChord = beforeFirst ? timeline[firstChordIndex + 1] : chords.next;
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

  const togglePlay = useCallback(() => {
    const player = transport.current;
    if (taking || !player?.ready) return;
    if (player.playing) return pause();
    if (player.active.ended || player.timeMs >= track.durationMs) player.seek(0);
    void player.play().then(refresh);
    refresh();
  }, [pause, refresh, taking, track.durationMs]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const space = event.code === "Space" || event.key === " ";
      const skip = event.key === "ArrowLeft" ? -5000 : event.key === "ArrowRight" ? 5000 : 0;
      if ((!space && !skip) || event.defaultPrevented ||
          event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable ||
          target.closest('textarea, [role="textbox"], input:not([type="range"]), audio[controls]'))) return;

      // Reserve transport keys even when a button, slider or measure selector has focus.
      event.preventDefault();
      if (skip) {
        const player = transport.current;
        if (!taking && player?.ready) seekTo(player.timeMs + skip);
      } else if (!event.repeat) togglePlay();
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [seekTo, taking, togglePlay]);

  const views = (track.chart || leadUrl) && <div className={styles.viewSwitch} role="group" aria-label="Affichage du morceau">
    <button type="button" aria-pressed={view === "chord"} onClick={() => setView("chord")}>Accord en cours</button>
    {track.chart && <button type="button" aria-pressed={view === "chart"} onClick={() => setView("chart")}>Grille complète</button>}
    {leadUrl && <button type="button" aria-pressed={view === "tab"} onClick={() => setView("tab")}>Tablature</button>}
  </div>;
  const header = <div key="header" className={styles.playerHeader}>
    {expanded ? <div className={styles.nowPlaying}>
      <h2>{track.title}</h2>
      <p>{track.key} · {playingTempo} · {speedPercent} %</p>
    </div> : views}
    <FullscreenButton workspace={fullscreen} />
  </div>;
  const score = view === "tab" && leadUrl
    ? <LeadTabViewer key="score" url={leadUrl} timeMs={musicTime} onSeek={seekTo} disabled={taking || !state.ready} chord={current?.symbol} />
    : view === "chart" && track.chart
    ? <ChordChart key="score" track={track} timeMs={musicTime} playing={taking || state.playing} allowDiagrams={canShowDiagrams} expanded={expanded} />
    : <div key="score" className={styles.chord} aria-live="polite" aria-atomic="true">
        {timeline.length === 0 ? <span className={styles.noChords}>Accords non disponibles</span> : current && <>
          <span>{beforeFirst ? "Premier accord" : "Accord en cours"}</span>
          {canShowDiagrams && (isChord(current.symbol) || parseChordName(current.symbol))
            ? <ChordDiagramButton key={current.symbol} name={current.symbol} className={styles.chordButton}>
                <BackingChordPositions symbol={current.symbol} />
              </ChordDiagramButton>
            : <strong>{current.symbol}</strong>}
          {nextChord && <p>Suivant · <b>{nextChord.symbol}</b></p>}
        </>}
      </div>;
  const seek = <div key="seek" className={styles.seek}>
    <label className="sr-only" htmlFor={`${id}-seek`}>Position dans le morceau</label>
    <input id={`${id}-seek`} type="range" min="0" max={track.durationMs} step="100" value={displayTime} disabled={taking || !state.ready} aria-keyshortcuts="ArrowLeft ArrowRight" aria-valuetext={formatTrackTime(displayTime)} onChange={e => { transport.current?.seek(Number(e.target.value)); refresh(); }} />
    <div className={styles.times}><span>{formatTrackTime(displayTime)}</span><span>{formatTrackTime(track.durationMs)}</span></div>
  </div>;
  const toolbar = <div key="toolbar" className={styles.toolbar}>
    <button type="button" className={`${styles.tool} ${styles.play}`} disabled={taking || !state.ready} aria-keyshortcuts="Space" onClick={togglePlay}>
      <span aria-hidden="true">{state.playing ? "Ⅱ" : "▶"}</span> {state.playing ? "Pause" : "Lire"}
    </button>
    {track.audio.exampleUrl ? <button type="button" className={styles.tool} aria-pressed={exampleOn}
      aria-label={expanded ? "Solo de guitare" : undefined} title="Avec guitare solo" disabled={taking || !state.example}
      onClick={() => { void transport.current?.switchMode(exampleOn ? "BACKING" : "EXAMPLE").then(refresh); refresh(); }}>
      <span className={styles.switch} aria-hidden="true" />
      {expanded ? "Solo" : "Avec guitare solo"}
    </button> : !expanded && <Link className={styles.contribute} href={`/backing-tracks/${encodeURIComponent(track.slug)}/submit-example/`}>Proposer un solo</Link>}
    {expanded && track.chart && !leadUrl && <ViewButton showChart={view === "chart"} onClick={() => setView(view === "chart" ? "chord" : "chart")} />}
    <GuitarTakePanel track={track} volume={volume} playbackRate={state.playbackRate} fullscreen={expanded}
      playerPlaying={state.playing} onBegin={pause} onTransportChange={setTakeTime} />
    <PlayerSettingsButton disabled={taking}>{settings}</PlayerSettingsButton>
  </div>;
  // Keep the same audio and recording controls mounted when their reading order changes.
  return <section ref={workspace} className={`${styles.player} ${expanded ? styles.expanded : ""}`} aria-label={`Lecteur : ${track.title}`}>
    <audio ref={backing} preload="metadata" /><audio ref={example} preload="metadata" />
    {showTrackInfo && !expanded && <>
      <h2>{track.title}</h2>
      <p className={styles.meta}>{styleLabel(track.style)} · {track.key} · {formatTrackTempo(track.bpm)}</p>
    </>}
    <p role="status" className={styles.message}>{state.message}</p>
    {!expanded && speedPercent !== 100 && <p className={styles.speedNotice}>Lecture à {speedPercent} % · {playingTempo}</p>}
    {expanded ? [header, leadUrl && <div key="views" className={styles.tabViews}>{views}</div>, score, seek, toolbar] : [toolbar, seek, header, score]}
  </section>;
}
