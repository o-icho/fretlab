import { useMemo } from "react";
import type { EarExercise } from "@/domain/music/earTraining";
import { ChordPositions } from "@/features/chords/components/ChordPositions";
import { earChordPositions } from "./earChordPositions";

export default function EarChordPositions({ exercise }: { exercise: EarExercise }) {
  const positions = useMemo(() => earChordPositions(exercise), [exercise]);
  return <ChordPositions name={exercise.answer} positions={positions} />;
}
