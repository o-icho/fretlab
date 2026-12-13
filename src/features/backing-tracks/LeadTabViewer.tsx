import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { leadPosition, type LeadTab } from "./leadTab";
import styles from "./LeadTabViewer.module.css";

type Props = {
  url: string;
  timeMs: number;
  chord?: string;
  disabled: boolean;
  onSeek(ms: number): void;
};

// Static, build-validated alphaTab notation. Don't reparse the SVG on audio ticks.
const Notation = memo(function Notation({ tab }: { tab: LeadTab }) {
  return <div aria-hidden="true" className={styles.ink}>
    {tab.strips.map(strip => <div key={strip.x} style={{ left: strip.x }}
      dangerouslySetInnerHTML={{ __html: strip.svg }} />)}
  </div>;
});

const Measures = memo(function Measures({ tab, onSeek, disabled }: Pick<Props, "onSeek" | "disabled"> & { tab: LeadTab }) {
  return tab.bars.map(({ start, x, width }, i) => <button key={i} type="button" className={styles.bar}
    tabIndex={-1} aria-label={`Aller à la mesure ${i + 1}`} disabled={disabled}
    style={{ left: x, width }} onClick={() => onSeek(start)} />);
});

function Score({ tab, timeMs, disabled, onSeek, chord }: Omit<Props, "url"> & { tab: LeadTab }) {
  const view = useRef<HTMLDivElement>(null);
  const { index, noteX, cursorX } = leadPosition(tab, timeMs);
  const bar = tab.bars[index];
  const last = tab.strips[tab.strips.length - 1];
  const options = useMemo(() => tab.bars.map((_, i) =>
    <option key={i} value={i}>Mesure {i + 1} / {tab.bars.length}</option>), [tab]);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(view.current!);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const box = view.current!;
    if (!width) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced && noteX >= box.scrollLeft + 16 && noteX < box.scrollLeft + width - 32) return;
    box.scrollLeft = Math.max(0, (reduced ? noteX : cursorX) - width * .32);
  }, [cursorX, noteX, width]);
  const jump = (i: number) => onSeek(tab.bars[i].start);
  return <div className={styles.panel}>
    <div className={styles.nav}>
      <button type="button" aria-label="Mesure précédente" disabled={disabled || index === 0} onClick={() => jump(index - 1)}>‹</button>
      <select aria-label="Mesure de la tablature" value={index} disabled={disabled} onChange={event => jump(Number(event.target.value))}>
        {options}
      </select>
      <button type="button" aria-label="Mesure suivante" disabled={disabled || index + 1 === tab.bars.length} onClick={() => jump(index + 1)}>›</button>
      <strong>{chord}</strong>
    </div>
    <div className={styles.viewport} ref={view}>
      <div className={styles.strip} style={{ width: last.x + last.width, height: last.height }}>
        <div className={styles.active} style={{ left: bar.x, width: bar.width }} />
        <div className={styles.note} style={{ transform: `translateX(${noteX}px)` }} />
        <Notation tab={tab} />
        <Measures tab={tab} disabled={disabled} onSeek={onSeek} />
      </div>
    </div>
  </div>;
}

export default function LeadTabViewer({ url, ...props }: Props) {
  const [tab, setTab] = useState<LeadTab>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw Error();
      const data: LeadTab = await response.json();
      if (!data.bars?.length || !data.strips?.length) throw Error();
      if (!controller.signal.aborted) setTab(data);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [url, retry]);
  if (failed) return <div role="status">Tablature indisponible. <button type="button"
    onClick={() => { setFailed(false); setRetry(n => n + 1); }}>Réessayer</button></div>;
  if (!tab) return <p role="status">Chargement de la tablature…</p>;
  return <Score tab={tab} {...props} />;
}
