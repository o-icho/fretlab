import { MidiNotePlayer } from "../audio/MidiNotePlayer.ts";

const STRING_SPACING_SECONDS = 0.6;
const STRUM_SPACING_SECONDS = 0.012;

export class ChordAudio extends MidiNotePlayer {
  constructor() {
    super((count, together) =>
      Array.from({ length: count }, (_, index) => index * (together ? STRUM_SPACING_SECONDS : STRING_SPACING_SECONDS)),
    );
  }
}
