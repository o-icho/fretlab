"use client";

import { useState } from "react";
import { useMetronome } from "./useMetronome";
import { TapTempo } from "./TapTempoControl";
import { GrooveControl } from "./GrooveControl";
import {
  MAX_BPM,
  MIN_BPM,
  SIGNATURES,
  beatsPerBar,
  isTimeSignature,
  parseBpm,
  nextBeatSound,
  signatureDescription,
} from "./rhythm";
import styles from "./metronome.module.css";

const SOUND_LABELS = {
  accent: "son accentué",
  normal: "son normal",
  silent: "silence",
} as const;

export function Metronome() {
  const { settings, update, cycleBeat, status, beat, error, toggle, stop } = useMetronome();
  const [draft, setDraft] = useState<string | null>(null);
  const playing = status === "playing";
  const count = beatsPerBar(settings.signature);
  const beatUnit = settings.signature.endsWith("/8") ? "Croche" : "Temps";
  const changeBpm = (value: number) => {
    setDraft(null);
    update({ bpm: value });
  };
  function commitDraft() {
    const value = parseBpm(draft ?? String(settings.bpm));
    if (value !== null) update({ bpm: value });
    setDraft(null);
  }

  const stepButton = (step: number) => {
    const label = step > 0 ? `+${step}` : `−${Math.abs(step)}`;
    return (
      <button
        type="button"
        onClick={() => changeBpm(settings.bpm + step)}
        disabled={settings.bpm === (step < 0 ? MIN_BPM : MAX_BPM)}
        aria-label={`${label} BPM`}
      >
        {label}
      </button>
    );
  };

  return (
    <section className={styles.panel} aria-label="Métronome">
      <div className={styles.steps}>
        <div>{stepButton(-1)}{stepButton(-5)}</div>
        <label className={styles.numeric}>
          <input
            id="bpm-number"
            type="number"
            inputMode="numeric"
            aria-label="Tempo en BPM"
            min={MIN_BPM}
            max={MAX_BPM}
            step={1}
            value={draft ?? settings.bpm}
            onFocus={event => event.target.select()}
            onChange={(event) => {
              setDraft(event.target.value);
              const value = Number(event.target.value);
              if (value >= MIN_BPM && value <= MAX_BPM) update({ bpm: value });
            }}
            onBlur={commitDraft}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
          />
          BPM
        </label>
        <div>{stepButton(1)}{stepButton(5)}</div>
      </div>
      <input
        id="bpm-slider"
        aria-label="Régler le tempo"
        aria-valuetext={`${settings.bpm} BPM`}
        type="range"
        min={MIN_BPM}
        max={MAX_BPM}
        value={settings.bpm}
        onChange={(event) => changeBpm(Number(event.target.value))}
      />
      <div className={styles.signature}>
        <label htmlFor="signature">Signature</label>
        <select
          id="signature"
          value={settings.signature}
          onChange={(event) => {
            if (isTimeSignature(event.target.value))
              update({ signature: event.target.value });
          }}
        >
          {SIGNATURES.map((value) => <option key={value}>{value}</option>)}
        </select>
      </div>
      <p className={styles.unit}>{signatureDescription(settings.signature)}</p>
      <div
        className={styles.beats}
        role="group"
        aria-label={`Sons des ${count} ${beatUnit === "Croche" ? "croches" : "temps"} de la mesure`}
      >
        {settings.beatSounds.map((sound, index) => {
          const current = index === beat && playing;
          return (
            <button
              key={index}
              type="button"
              aria-label={`${beatUnit} ${index + 1} : ${SOUND_LABELS[sound]}. Passer au ${SOUND_LABELS[nextBeatSound(sound)]}.`}
              aria-current={current ? "step" : undefined}
              title={`${SOUND_LABELS[sound]} → ${SOUND_LABELS[nextBeatSound(sound)]}`}
              onClick={() => cycleBeat(index)}
              className={`${styles.beat} ${styles[sound]} ${current ? styles.active : ""}`}
            >
              <span className={styles.circle} aria-hidden="true">
                {sound === "accent" ? ">" : sound === "normal" ? "•" : ""}
              </span>
              <span aria-hidden="true">{index + 1}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className={styles.start}
        onClick={() => void toggle()}
        aria-label={
          status === "stopped"
            ? "Démarrer le métronome"
            : "Arrêter le métronome"
        }
      >
        <span aria-hidden="true">{status === "stopped" ? "▶" : "■"}</span>
        {status === "stopped" ? "Démarrer" : "Arrêter"}
      </button>
      <div role="status" className={error ? styles.status : "sr-only"}>
        {error || (playing ? "Métronome en lecture" : status === "starting" ? "Activation de l’audio…" : null)}
      </div>
      <TapTempo onTempo={changeBpm}>
        <GrooveControl bpm={settings.bpm} signature={settings.signature}
          volume={settings.volume} onOpen={stop} />
      </TapTempo>
      <details className={styles.settings}>
        <summary>Réglages · Volume {Math.round(settings.volume * 100)} %</summary>
        <label className={styles.volume} htmlFor="metronome-volume">
          Volume <span>{Math.round(settings.volume * 100)} %</span>
        </label>
        <input
          id="metronome-volume"
          aria-valuetext={`${Math.round(settings.volume * 100)} %`}
          type="range"
          min={0}
          max={100}
          value={Math.round(settings.volume * 100)}
          onChange={(event) =>
            update({ volume: Number(event.target.value) / 100 })
          }
        />
      </details>
      <p className={styles.note}>
        Données de tempo fournies par <a href="https://getsongbpm.com/">GetSongBPM</a>
      </p>
    </section>
  );
}
