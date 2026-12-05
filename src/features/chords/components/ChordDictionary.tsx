"use client";

import { useState } from "react";
import { GuitarChordDiagram } from "./GuitarChordDiagram";
import { ChordPlayback } from "./ChordPlayback";
import { playedNotes } from "../lib/voicing";
import {
  ROOTS,
  QUALITIES,
  QUALITY_LABELS,
  QUALITY_SUFFIXES,
  type ChordRoot,
  type ChordQuality,
} from "../lib/model";
import { findChord, chordDescription } from "../lib/search";
import styles from "./chords.module.css";

const TYPE_GROUPS = [
  { label: "Types d’accords", types: QUALITIES.filter((q) => !/\/[A-G]/.test(QUALITY_SUFFIXES[q])) },
  { label: "Accords avec basse indiquée", types: QUALITIES.filter((q) => /\/[A-G]/.test(QUALITY_SUFFIXES[q])) },
];

export function ChordDictionary() {
  const [root, setRoot] = useState<ChordRoot>("A");
  const [quality, setQuality] = useState<ChordQuality>("minor");
  const [positionIndex, setPositionIndex] = useState(0);
  const [showFingers, setShowFingers] = useState(true);
  const chord = findChord(root, quality);
  const position = chord?.positions[positionIndex];
  const notes = chord && position ? playedNotes(chord, position) : [];
  function filter(nextRoot: ChordRoot, nextQuality: ChordQuality) {
    setRoot(nextRoot);
    setQuality(nextQuality);
    setPositionIndex(0);
  }
  return (
    <section
      className={styles.workspace}
      aria-label="Choisir un accord de guitare"
    >
      <div className={styles.controls}>
        <div className={styles.filter}>
          <label htmlFor="chord-root">Fondamentale</label>
          <select
            id="chord-root"
            value={root}
            onChange={(event) =>
              filter(event.target.value as ChordRoot, quality)
            }
          >
            {ROOTS.map((note) => (
              <option key={note} value={note}>
                {note}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.filter}>
          <label htmlFor="chord-quality">Type d’accord</label>
          <select
            id="chord-quality"
            value={quality}
            onChange={(event) =>
              filter(root, event.target.value as ChordQuality)
            }
          >
            {TYPE_GROUPS.map(({ label, types }) => (
              <optgroup key={label} label={label}>
                {types.map((type) => (
                  <option key={type} value={type} disabled={!findChord(root, type)}>
                    {QUALITY_LABELS[type]}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      </div>
      <div className={styles.result} aria-live="polite" aria-atomic="true">
        {chord && position ? (
          <>
            <div className={styles.diagramPanel}>
              <div className={styles.chordHeading}>
                <h2>{chord.displayName}</h2>
                <p>{chordDescription(chord)}</p>
              </div>
              <div className={styles.diagram}>
                <GuitarChordDiagram
                  position={position}
                  name={chord.displayName}
                  showFingers={showFingers}
                />
              </div>
              <p className={styles.playedNotes}>
                Notes jouées <strong>{notes.map((note) => note.name).join(" – ")}</strong>
              </p>
              <div className={styles.positionNav}>
                <button
                  type="button"
                  disabled={positionIndex === 0}
                  aria-label="Position précédente"
                  onClick={() => setPositionIndex((value) => value - 1)}
                >
                  ←
                </button>
                <span>
                  Position {positionIndex + 1} / {chord.positions.length}
                </span>
                <button
                  type="button"
                  disabled={positionIndex === chord.positions.length - 1}
                  aria-label="Position suivante"
                  onClick={() => setPositionIndex((value) => value + 1)}
                >
                  →
                </button>
              </div>
              <ChordPlayback notes={notes} />
            </div>
            <aside className={styles.guide}>
              <h3>Lire le diagramme</h3>
              <p>
                La corde la plus grave est à gauche. Les points indiquent les
                cases à appuyer et les chiffres, les doigts à utiliser.
              </p>
              <dl>
                <div>
                  <dt>O</dt>
                  <dd>Corde ouverte, à jouer sans l’appuyer.</dd>
                </div>
                <div>
                  <dt>X</dt>
                  <dd>Corde à ne pas jouer.</dd>
                </div>
                <div>
                  <dt>1–4</dt>
                  <dd>Index, majeur, annulaire, auriculaire.</dd>
                </div>
                <div>
                  <dt className={styles.barreLegend}>━</dt>
                  <dd>Un barré se joue avec un doigt sur plusieurs cordes.</dd>
                </div>
              </dl>
              <label className={styles.fingerToggle}>
                <input
                  type="checkbox"
                  checked={showFingers}
                  onChange={(event) => setShowFingers(event.target.checked)}
                />
                Afficher les numéros de doigts
              </label>
              <p className={styles.fretsText}>
                Cases (grave → aigu) :{" "}
                <strong>
                  {position.frets
                    .map((fret) => (fret === -1 ? "X" : fret))
                    .join(" · ")}
                </strong>
              </p>
              <p className={styles.tuning}>
                Accordage standard : Mi · La · Ré · Sol · Si · Mi
              </p>
            </aside>
          </>
        ) : (
          <div className={styles.empty}>
            <h2>Aucun doigté disponible pour {root}{QUALITY_SUFFIXES[quality]}</h2>
            <p>Choisissez une autre fondamentale ou un autre type d’accord.</p>
          </div>
        )}
      </div>
      <p className={styles.source}>
        Doigtés issus du dataset{" "}
        <a
          href="https://github.com/tombatossals/chords-db"
          target="_blank"
          rel="noreferrer"
        >
          chords-db
        </a>{" "}
        de David Rubert (MIT), intégrés et vérifiés localement. Les noms
        enharmoniques partagent les mêmes positions.
      </p>
    </section>
  );
}
