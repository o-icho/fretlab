import { useState, type ReactNode } from "react";
import { PlayerDialog } from "./PlayerDialog";
import styles from "./backingTracks.module.css";

export function PlayerSettingsButton({ disabled, children }: { disabled: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={styles.tool} disabled={disabled} aria-haspopup="dialog"
      aria-label="Réglages de lecture" title="Vitesse de lecture et volume" onClick={() => setOpen(true)}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <path strokeLinejoin="round" d="M10 2h4l.8 2.6 1.8 1 2.7-.5 2 3.5-1.8 2.1v2.6l1.8 2.1-2 3.5-2.7-.5-1.8 1L14 22h-4l-.8-2.6-1.8-1-2.7.5-2-3.5 1.8-2.1v-2.6L2.7 8.6l2-3.5 2.7.5 1.8-1Z" />
        <circle cx="12" cy="12" r="3.4" />
      </svg>
      Réglages
    </button>
    {open && <PlayerDialog title="Paramètres de lecture" closeLabel="Fermer les paramètres" placement="settings"
      onDismiss={() => setOpen(false)}>{children}</PlayerDialog>}
  </>;
}

export function ViewButton({ showChart, onClick }: { showChart: boolean; onClick(): void }) {
  const label = showChart ? "Accord en cours" : "Grille complète";
  return <button type="button" className={styles.tool} aria-label={label} title={label} onClick={onClick}>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      {showChart ? <path d="M18 6a8 8 0 1 0 0 12" strokeWidth="3" strokeLinecap="round" /> : <>
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M3 9h18M3 15h18M9 3v18m6-18v18" />
      </>}
    </svg>
    {showChart ? "Accord" : "Grille"}
  </button>;
}
