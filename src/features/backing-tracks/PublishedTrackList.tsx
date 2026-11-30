"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { BackingTrack, BackingTrackSummary } from "@/domain/music/backingTracks";
import { styleLabel } from "./filterConfig";
import { formatTrackTempo } from "./formatTempo";
import { TrackDetailPlayer } from "./TrackDetailPlayer";
import styles from "./backingTracks.module.css";

interface TrackListProps {
  tracks: readonly BackingTrackSummary[];
  localTracks?: readonly BackingTrack[];
  children?: ReactNode;
}

export function PublishedTrackList({ tracks, localTracks = [], children }: TrackListProps) {
  const [selected, setSelected] = useState<BackingTrackSummary | null>(null);
  const playerPanel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selected) {
      playerPanel.current?.focus({ preventScroll: true });
      playerPanel.current?.scrollIntoView({ block: "start" });
    }
  }, [selected]);

  return <>
    <ul className={styles.results}>
      {tracks.map(track => <li key={track.id}>
        <h2>{localTracks.some(local => local.id === track.id)
          ? track.title
          : <Link href={`/backing-tracks/${track.slug}/`}>{track.title}</Link>}
        </h2>
        <p>{styleLabel(track.style)} · {track.key} · {formatTrackTempo(track.bpm)}</p>
        <button onClick={() => setSelected(track)} aria-label={`Ouvrir le player : ${track.title}`}>Écouter</button>
      </li>)}
    </ul>
    {children}
    {selected && <div ref={playerPanel} tabIndex={-1} aria-label={`Player : ${selected.title}`} className={styles.selection}>
      <button onClick={() => setSelected(null)}>Fermer le player</button>
      <TrackDetailPlayer key={selected.id} summary={selected} localTrack={localTracks.find(t => t.id === selected.id)} />
    </div>}
  </>;
}
