"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useAudioPause } from "@/features/audio/useAudioPause";
import { METRONOME_BPM_RANGE, type BpmRange } from "@/domain/rhythm/tempo";
import { emptyTapSequence, estimateTapTempo, recordTap, TAP_RESET_MS } from "./tapTempo";
import styles from "./metronome.module.css";

export function TapTempo({ onTempo, range = METRONOME_BPM_RANGE, children }: { onTempo: (bpm: number) => void; range?: BpmRange; children?: ReactNode }) {
  const sequence = useRef(emptyTapSequence());
  const [current, setCurrent] = useState(emptyTapSequence);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reset = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    sequence.current = emptyTapSequence();
    setCurrent(sequence.current);
  }, []);
  useAudioPause(reset);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function tap() {
    const next = recordTap(sequence.current, performance.now());
    sequence.current = next;
    setCurrent(next);
    const estimate = estimateTapTempo(next, range);
    if (estimate.stable && estimate.inRange && estimate.bpm !== null) onTempo(estimate.bpm);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(reset, TAP_RESET_MS);
  }
  const estimate = estimateTapTempo(current, range);
  const applied = estimate.stable && estimate.inRange;
  const message = current.lastTap === null
    ? "Sur TAP, marquez au moins 5 pulsations régulières."
    : estimate.bpm === null
      ? `${current.intervals.length + 1} / 5 frappes minimum · continuez à taper.`
      : !estimate.stable
        ? "Continuez à taper pour stabiliser le tempo."
        : !estimate.inRange
          ? `Tempo mesuré hors de la plage ${range.min}–${range.max} BPM. Le tempo actuel est conservé.`
          : "Tempo appliqué automatiquement.";

  return (
    <div className={styles.tapTempo}>
      <div className={styles.tapActions}>
        <button
          type="button"
          className={styles.tapButton}
          aria-label="TAP : taper le tempo"
          aria-describedby="tap-help"
          onClick={tap}
          onKeyDown={(event) => {
            // Native click handles pointer, touch and keyboard exactly once.
            if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
          }}
        >
          TAP
        </button>
        {children}
      </div>
      <div id="tap-help" role="status" aria-atomic="true" className={applied ? styles.tapApplied : undefined}>
        {estimate.bpm !== null && <strong>{estimate.bpm} BPM · </strong>}
        {message}
      </div>
    </div>
  );
}
