import { useEffect, useState, type ReactNode } from "react";
import type { BackingTrack, BackingTrackSummary } from "@/domain/music/backingTracks";
import { loadTrackDetail } from "./detail";

export function TrackDetail({ summary, localTrack, loading, children }: {
  summary: BackingTrackSummary;
  localTrack?: BackingTrack;
  loading: ReactNode;
  children: (track: BackingTrack) => ReactNode;
}) {
  const [track, setTrack] = useState<BackingTrack>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (localTrack) return;
    const controller = new AbortController();
    void loadTrackDetail(summary, controller.signal).then(value => {
      if (!controller.signal.aborted) setTrack(value);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [summary, localTrack, attempt]);

  const detail = localTrack ?? track;
  if (detail) return children(detail);
  if (failed) return <div role="status">
    <p>Le détail du morceau est indisponible ou invalide.</p>
    <button type="button" onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>Réessayer</button>
  </div>;
  return loading;
}
