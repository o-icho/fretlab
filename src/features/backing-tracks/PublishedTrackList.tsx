"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { BackingTrack, BackingTrackSummary } from "@/domain/music/backingTracks";
import { styleLabel } from "./filterConfig";
import { formatTrackTempo } from "./formatTempo";
import { formatTrackTime } from "./formatTrackTime";
import { TrackDetail } from "./TrackDetail";
import { TrackDetailPlayer } from "./TrackDetailPlayer";
import { ChordChart } from "./ChordChart";
import styles from "./backingTracks.module.css";

interface TrackListProps {
  tracks: readonly BackingTrackSummary[];
  localTracks?: readonly BackingTrack[];
  children?: ReactNode;
}

export function PublishedTrackList({ tracks, localTracks = [], children }: TrackListProps) {
  const [selected, setSelected] = useState<BackingTrackSummary | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const listId = useId();
  const playerPanel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selected) {
      playerPanel.current?.focus({ preventScroll: true });
      playerPanel.current?.scrollIntoView({ block: "start" });
    }
  }, [selected]);

  return <>
    <ul className={styles.results}>
      {tracks.map(track => {
        const localTrack = localTracks.find(local => local.id === track.id);
        const expanded = previewId === track.id;
        const panelId = `${listId}-progression-${track.id}`;
        return <li key={track.id}>
          <h2>{localTrack ? track.title : <Link href={`/backing-tracks/${track.slug}/`}>{track.title}</Link>}</h2>
          <p>{styleLabel(track.style)} · {track.key} · {formatTrackTempo(track.bpm)}</p>
          <div className={styles.cardActions}>
            <button type="button" onClick={() => setSelected(track)} aria-label={`Ouvrir le player : ${track.title}`}>Écouter</button>
            <button type="button" className={styles.previewToggle} aria-expanded={expanded} aria-controls={panelId}
              aria-label={`Grille d’accords de ${track.title}`}
              onClick={() => setPreviewId(expanded ? null : track.id)}>
              Grille d’accords <span aria-hidden="true" className={styles.chevron} />
            </button>
          </div>
          <div id={panelId} hidden={!expanded} className={styles.previewPanel}
            role="region" aria-label={`Progression d’accords de ${track.title}`}>
            {expanded && <TrackDetail summary={track} localTrack={localTrack} loading={<p role="status">Chargement de la grille…</p>}>
              {detail => detail.chart ? <ChordChart track={detail} /> : detail.chordTimeline.length ? <ol className={styles.previewChords} tabIndex={0}>
                {detail.chordTimeline.map(({ symbol, startMs }) => <li key={startMs}>
                  <strong>{symbol}</strong>
                  <time dateTime={`PT${startMs / 1000}S`}>{formatTrackTime(startMs, true)}</time>
                </li>)}
              </ol> : <p>La progression d’accords de ce morceau n’est pas renseignée.</p>}
            </TrackDetail>}
          </div>
        </li>;
      })}
    </ul>
    {children}
    {selected && <div ref={playerPanel} tabIndex={-1} aria-label={`Player : ${selected.title}`} className={styles.selection}>
      <button onClick={() => setSelected(null)}>Fermer le player</button>
      <TrackDetailPlayer key={selected.id} summary={selected} localTrack={localTracks.find(t => t.id === selected.id)} />
    </div>}
  </>;
}
