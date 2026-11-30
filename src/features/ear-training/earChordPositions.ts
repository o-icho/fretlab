import type { EarExercise } from "../../domain/music/earTraining.ts";
import type { ChordPosition } from "../chords/lib/model.ts";
import { positionsForChordTones } from "../chords/lib/symbolPositions.ts";

export function earChordPositions(exercise: EarExercise): readonly ChordPosition[] {
  if (exercise.kind !== "chord") return [];
  return positionsForChordTones(exercise.answer, exercise.midi, exercise.midi[0]);
}
