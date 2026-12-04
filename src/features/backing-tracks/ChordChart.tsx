"use client";

import dynamic from "next/dynamic";
import { memo, useLayoutEffect, useMemo, useRef } from "react";
import type { BackingTrack } from "@/domain/music/backingTracks";
import { activeChartChord, buildChordChart, chartBarAt, type ChartBar, type ChartRow } from "@/domain/music/chordChart";
import { parseChord } from "@/domain/music/chords";
import { parseChordName } from "@/domain/music/query";
import { ChordDiagramButton } from "@/features/chords/components/ChordDiagramButton";
import { formatTrackTime } from "./formatTrackTime";
import styles from "./ChordChart.module.css";

const BackingChordPositions = dynamic(() => import("./BackingChordPositions"), {
  loading: () => <p role="status">Chargement du diagramme…</p>,
});

// Keep the navigation marks legible even on devices without a music font.
function Mark({ name }: { name: "Segno" | "Coda" | "Point d’orgue" }) {
  return <svg className={styles.mark} viewBox="0 0 32 32" role="img" aria-label={name}
    fill="none" stroke="currentColor" strokeWidth="2.5">
    {name === "Coda" && <>
      <circle cx="16" cy="16" r="10" />
      <path d="M16 0v32M0 16h32" />
    </>}
    {name === "Segno" && <>
      <path d="M19 7C15-1 2 4 7 11c4 6 19 6 19 13 0 6-11 8-14 1" strokeWidth="4" />
      <path d="M25 1 7 31" />
      <circle cx="4" cy="18" r="1" /><circle cx="28" cy="14" r="1" />
    </>}
    {name === "Point d’orgue" && <>
      <path d="M2 23a14 14 0 0 1 28 0" strokeWidth="3" />
      <circle cx="16" cy="20" r="1.8" />
    </>}
  </svg>;
}

function Meter({ value }: { value: string }) {
  const [top, bottom] = value.split("/");
  return <span className={styles.meter} role="img" aria-label={`Signature ${value}`}>
    <span>{top}</span><span>{bottom}</span>
  </span>;
}

function accidentals(value: string) {
  return value.replaceAll("#", "♯").replaceAll("b", "♭");
}

function SymbolName({ symbol }: { symbol: string }) {
  const chord = parseChord(symbol);
  if (!chord) return symbol;
  const minor = chord.suffix.startsWith("m") && !chord.suffix.startsWith("maj") && !chord.suffix.startsWith("min");
  const extension = minor ? chord.suffix.slice(1) : chord.suffix;
  return <>{accidentals(chord.root.name)}{minor && "m"}
    {extension && <sup>{accidentals(extension)}</sup>}
    {chord.bass && <><wbr /><span className={styles.bass}>/{accidentals(chord.bass.name)}</span></>}
  </>;
}

function Measure({ bar, activeChord, diagrams }: {
  bar: ChartBar; activeChord: number; diagrams: boolean;
}) {
  const multiple = bar.chords.length > 1;
  return <>
    {bar.fermata && <span className={styles.fermata}><Mark name="Point d’orgue" /></span>}
    <div className={multiple ? styles.changes : styles.single}>
      {bar.chords.map(({ symbol, beat }, index) => {
        const name = <SymbolName symbol={symbol} />;
        return <div key={index} className={styles.event} data-current={index === activeChord || undefined}
          data-chord={symbol} data-long={symbol.length > 4 || undefined}>
          {diagrams && (parseChord(symbol) || parseChordName(symbol))
            ? <ChordDiagramButton name={symbol} label={name} className={styles.diagram}>
                <BackingChordPositions symbol={symbol} />
              </ChordDiagramButton>
            : <span className={styles.symbol}>{name}</span>}
          {multiple && <small className={styles.beat}>
            {beat === 0 ? "Levée" : `t. ${beat.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}`}
          </small>}
        </div>;
      })}
    </div>
  </>;
}

const Line = memo(function Line({ row, bars, current, activeChord, diagrams }: {
  row: ChartRow; bars: ChartBar[]; current?: number; activeChord: number; diagrams: boolean;
}) {
  const dense = row.cells.some(({ bar }) => bar.chords.length > 1 || bar.chords[0]?.symbol.length > 3);
  return <li className={styles.line} data-coda={row.coda || undefined}>
    <div className={styles.heading}>
      {row.segno && <Mark name="Segno" />}
      {row.coda && <Mark name="Coda" />}
      {row.section && <strong className={styles.section}>{row.section}</strong>}
      {row.showMeter && <Meter value={row.cells[0].bar.meter} />}
      <span>Mes. {row.ranges.map(({ first, last }) => first === last ? first : `${first}–${last}`).join(" / ")}</span>
      <span className={styles.timestamps}>
        {row.ranges.map(({ first }) => formatTrackTime(Math.round(bars[first - 1].startMs / 1000) * 1000)).join(" / ")}
        {row.repeatEnd && <strong className={styles.repeatCount} aria-label={`${row.repeatCount} passages`}>×{row.repeatCount}</strong>}
      </span>
    </div>
    <ol className={styles.measures} data-dense={dense || undefined}
      data-repeat-start={row.repeatStart || undefined} data-repeat-end={row.repeatEnd || undefined}
      data-final={row.final || undefined}>
      {row.cells.map(({ bar, occurrences }) => {
        const active = current !== undefined && occurrences.includes(current);
        const number = active ? current : bar.number;
        return <li key={bar.number} className={styles.measure} aria-label={`Mesure ${number}`}
          data-measure={number} aria-current={active ? "step" : undefined}>
          <Measure bar={bar} activeChord={active ? activeChord : -1} diagrams={diagrams} />
        </li>;
      })}
    </ol>
    {row.note && <div className={styles.note}>{row.note}</div>}
    {row.toCoda && <div className={styles.direction}>
      Au retour, après les reprises, aller à la coda <Mark name="Coda" />
    </div>}
    {row.dalSegno && <div className={styles.direction}>
      D.S. al Coda · Reprendre au signe <Mark name="Segno" />
    </div>}
  </li>;
});

// The transport updates every frame. Only redraw the score on musical transitions.
const Sheet = memo(function Sheet({ title, rows, bars, current, activeChord, preview, playing, diagrams, expanded }: {
  title: string; rows: ChartRow[]; bars: ChartBar[]; current?: number; activeChord: number;
  preview: boolean; playing: boolean; diagrams: boolean; expanded: boolean;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const legend = useMemo(() => {
    const hints = [];
    if (bars.some(bar => bar.chords.length > 1)) hints.push("Temps indicatifs");
    if (bars.some(bar => bar.chords.some(chord => chord.symbol === "—"))) hints.push("— Accord non relevé");
    return hints.join("   ·   ");
  }, [bars]);
  const activeRow = current && rows.find(row => row.cells.some(cell => cell.occurrences.includes(current)));
  const occurrences = activeRow && activeRow.cells.find(cell => cell.occurrences.includes(current))?.occurrences;

  useLayoutEffect(() => {
    const panel = viewport.current;
    if (!panel || preview) return;
    followMeasure(panel);
  }, [current, activeChord, playing, preview]);

  useLayoutEffect(() => {
    const panel = viewport.current;
    if (!panel || preview) return;
    // The native viewport can finish resizing after the fullscreen button changes.
    const observer = new ResizeObserver(() => followMeasure(panel));
    observer.observe(panel);
    return () => observer.disconnect();
  }, [preview]);

  return <div className={preview ? styles.preview : styles.player} data-expanded={expanded || undefined}>
    {!preview && <div className={styles.position}>
      <span>Mesure {current ?? "—"} / {bars.length}</span>
      {current && occurrences && occurrences.length > 1 && <span>Passage {occurrences.indexOf(current) + 1} / {occurrences.length}</span>}
    </div>}
    <div className={styles.viewport} ref={viewport} role="region" aria-label={`Mesures de ${title}`} tabIndex={0}>
      {legend && <div className={styles.legend}>{legend}</div>}
      <ol className={styles.score}>
        {rows.map(row => <Line key={row.cells[0].bar.number} row={row} bars={bars} diagrams={diagrams}
          current={row === activeRow ? current : undefined} activeChord={row === activeRow ? activeChord : -1} />)}
      </ol>
    </div>
  </div>;
});

function followMeasure(panel: HTMLElement) {
  const cell = panel.querySelector<HTMLElement>('[aria-current="step"]');
  if (!cell) return;
  // scrollIntoView also moves the page, taking the transport out of reach.
  const bounds = panel.getBoundingClientRect();
  let target = cell.closest(`.${styles.line}`)!.getBoundingClientRect();
  if (target.height > panel.clientHeight) target = cell.getBoundingClientRect();
  if (target.height > panel.clientHeight) {
    target = cell.querySelector('[data-current]')?.getBoundingClientRect() ?? target;
  }
  if (target.top < bounds.top || target.bottom > bounds.bottom) {
    panel.scrollTop += target.top - bounds.top - (panel.clientHeight - target.height) / 2;
  }
}

export function ChordChart({ track, timeMs, playing = false, allowDiagrams = false, expanded = false }: {
  track: BackingTrack; timeMs?: number; playing?: boolean; allowDiagrams?: boolean; expanded?: boolean;
}) {
  const { rows, bars, timeline } = useMemo(() => buildChordChart(track), [track]);
  const current = timeMs === undefined ? undefined : chartBarAt(bars, timeMs);
  const activeChord = current && timeMs !== undefined ? activeChartChord(current, timeline, timeMs) : -1;
  return <Sheet title={track.title} rows={rows} bars={bars} current={current?.number} activeChord={activeChord}
    preview={timeMs === undefined} playing={playing} diagrams={allowDiagrams && !playing} expanded={expanded} />;
}
