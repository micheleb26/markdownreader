import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";

interface Props {
  x: number;
  y: number;
  canSelectAll: boolean;
  canCopy: boolean;
  onSelectAll(): void;
  onCopy(): void;
  onClose(): void;
}

/** Menu del tasto destro: «Seleziona tutto» e «Copia». */
export function ContextMenu({ x, y, canSelectAll, canCopy, onSelectAll, onCopy, onClose }: Props) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  // Il menu resta sempre dentro la finestra.
  useLayoutEffect(() => {
    const r = ref.current!.getBoundingClientRect();
    setPos({ left: Math.max(4, Math.min(x, window.innerWidth - r.width - 4)), top: Math.max(4, Math.min(y, window.innerHeight - r.height - 4)) });
  }, [x, y]);

  useEffect(() => {
    const outside = (e: Event) => !ref.current?.contains(e.target as Node) && onClose();
    window.addEventListener("mousedown", outside);
    window.addEventListener("scroll", outside, true);
    window.addEventListener("resize", onClose);
    window.addEventListener("blur", onClose);
    return () => {
      window.removeEventListener("mousedown", outside);
      window.removeEventListener("scroll", outside, true);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("blur", onClose);
    };
  }, [onClose]);

  const item = (label: string, shortcut: string, enabled: boolean, action: () => void) => (
    <button
      type="button"
      role="menuitem"
      disabled={!enabled}
      onClick={() => {
        action();
        onClose();
      }}
    >
      <span>{label}</span>
      <kbd>{shortcut}</kbd>
    </button>
  );

  return (
    <div
      ref={ref}
      className="context-menu"
      role="menu"
      aria-label={t("menu.label")}
      style={pos}
      onMouseDown={(e) => e.preventDefault()} // non perdere la selezione
      onContextMenu={(e) => e.preventDefault()}
    >
      {item(t("menu.selectAll"), "Ctrl+A", canSelectAll, onSelectAll)}
      {item(t("menu.copy"), "Ctrl+C", canCopy, onCopy)}
    </div>
  );
}
