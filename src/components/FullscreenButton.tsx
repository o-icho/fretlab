import { Icon } from "./Icon";
import type { useWorkspaceFullscreen } from "./useWorkspaceFullscreen";
import styles from "./FullscreenButton.module.css";

type Props = {
  workspace: ReturnType<typeof useWorkspaceFullscreen>;
  className?: string;
  enterLabel?: string;
};

export function FullscreenButton({ workspace, className = "", enterLabel = "Plein écran" }: Props) {
  const { active, enter, exit, enterButton, exitButton } = workspace;
  return (
    <button type="button" ref={active ? exitButton : enterButton}
      className={`${styles.button} ${className}`}
      aria-label={active ? "Quitter le plein écran" : undefined}
      title={active ? "Quitter le plein écran" : enterLabel}
      onClick={active ? exit : enter}>
      <Icon name={active ? "collapse" : "expand"} size={20} />
      {active ? "Quitter" : enterLabel}
    </button>
  );
}
