"use client";

import type { BackingTrack, BackingTrackSummary } from "@/domain/music/backingTracks";
import { BackingTrackPlayer } from "./BackingTrackPlayer";
import { TrackDetail } from "./TrackDetail";

export function TrackDetailPlayer({ summary, localTrack, showTrackInfo = true }: {
  summary: BackingTrackSummary;
  localTrack?: BackingTrack;
  showTrackInfo?: boolean;
}) {
  return <TrackDetail summary={summary} localTrack={localTrack}
    loading={<p role="status" className={showTrackInfo ? undefined : "sr-only"}>Chargement du lecteur…</p>}>
    {track => <BackingTrackPlayer key={track.id} track={track} showTrackInfo={showTrackInfo}
      leadUrl={!localTrack && "leadUrl" in summary && typeof summary.leadUrl === "string" ? summary.leadUrl : undefined} />}
  </TrackDetail>;
}
