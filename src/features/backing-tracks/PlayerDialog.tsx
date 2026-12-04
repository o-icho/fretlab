import { useLayoutEffect, useId, useRef, type ReactNode } from "react";
import styles from "./PlayerDialog.module.css";

export function PlayerDialog({ title, closeLabel, onDismiss, children, placement = "center" }: {
  title: string;
  closeLabel: string;
  onDismiss(): void;
  children: ReactNode;
  placement?: "settings" | "center";
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    function back(event: Event) {
      if (!element.open) return;
      event.preventDefault();
      element.close();
    }
    window.addEventListener("fretlab:back", back, true);
    return () => {
      window.removeEventListener("fretlab:back", back, true);
      element.close();
    };
  }, []);

  return <dialog ref={dialog} className={styles.dialog} data-placement={placement} aria-labelledby={heading}
    onClose={event => { if (!event.currentTarget.open) onDismiss(); }}
    onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
    <div className={styles.content}>
      <div className={styles.heading}>
        <h3 id={heading}>{title}</h3>
        <button type="button" aria-label={closeLabel} onClick={() => dialog.current?.close()}>×</button>
      </div>
      {children}
    </div>
  </dialog>;
}
