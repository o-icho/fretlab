import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import styles from "./chordDialog.module.css";

export function ChordDiagramButton({ name, label, className, children }: {
  name: string;
  label?: ReactNode;
  className: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    element.showModal();
    const onBack = (event: Event) => {
      if (!element.open) return;
      event.preventDefault();
      element.close();
    };
    window.addEventListener("fretlab:back", onBack);
    return () => window.removeEventListener("fretlab:back", onBack);
  }, [open]);

  return <>
    <button type="button" className={className} aria-haspopup="dialog"
      aria-label={`${name} · Voir le diagramme`} onClick={() => setOpen(true)}>
      {label ?? name}
    </button>
    {open && createPortal(
      <dialog ref={dialog} className={styles.chordDialog} aria-label={`Diagramme de ${name}`}
        onClose={() => setOpen(false)}>
        <header className={styles.dialogHeader}>
          <strong>{name}</strong>
          <button type="button" className={styles.closeDiagram} aria-label="Fermer le diagramme"
            onClick={() => dialog.current?.close()}>×</button>
        </header>
        {children}
      </dialog>, document.body)}
  </>;
}
