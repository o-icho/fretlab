import { useMemo } from "react";
import { ChordPositions } from "@/features/chords/components/ChordPositions";
import { resolveBackingChordDiagram } from "@/features/chords/lib/symbolPositions";
import styles from "./backingTracks.module.css";

export default function BackingChordPositions({ symbol }: { symbol: string }) {
  const { name, positions, separateBass } = useMemo(() => resolveBackingChordDiagram(symbol), [symbol]);
  return <>
    {separateBass && <p className={styles.diagramCaption}>
      <strong>{name}</strong> à la guitare · <strong>{separateBass}</strong> à la basse
    </p>}
    <ChordPositions name={name} positions={positions} />
  </>;
}
