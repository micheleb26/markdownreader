import type { ReactNode } from "react";
import { useI18n } from "../../i18n";
import { IconClose, IconEraser, IconMarker, IconPen, IconUndo } from "../../ui/icons";
import { INK_COLORS, type InkColor } from "../schema";
import { INK_HEX, type DrawMode } from "./InkLayer";

interface Props {
  mode: DrawMode;
  color: InkColor;
  width: number;
  canUndo: boolean;
  onMode(m: DrawMode): void;
  onColor(c: InkColor): void;
  onWidth(w: number): void;
  onUndo(): void;
  onClose(): void;
}

const WIDTHS = [2, 4, 7];

/** Barra degli strumenti di disegno a mano libera. */
export function DrawPalette({ mode, color, width, canUndo, onMode, onColor, onWidth, onUndo, onClose }: Props) {
  const { t } = useI18n();
  const tool = (m: DrawMode, label: string, icon: ReactNode) => (
    <button type="button" className={`btn-icon ${mode === m ? "on" : ""}`} aria-pressed={mode === m} aria-label={label} title={label} onClick={() => onMode(m)}>
      {icon}
    </button>
  );
  return (
    <div className="draw-palette" role="toolbar" aria-label={t("ink.toolbar")}>
      {tool("pen", t("ink.pen"), <IconPen />)}
      {tool("marker", t("ink.marker"), <IconMarker />)}
      {tool("eraser", t("ink.eraser"), <IconEraser />)}
      <span className="sep" />
      {INK_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          className={`ink-dot ${color === c ? "on" : ""}`}
          style={{ background: INK_HEX[c] }}
          aria-label={t("ink.color", { color: t(`color.${c}`) })}
          aria-pressed={color === c}
          title={t(`color.${c}`)}
          onClick={() => onColor(c)}
        />
      ))}
      <span className="sep" />
      {WIDTHS.map((w) => (
        <button key={w} type="button" className={`width-btn ${width === w ? "on" : ""}`} aria-label={t("ink.width", { w })} aria-pressed={width === w} title={t("ink.width", { w })} onClick={() => onWidth(w)}>
          <span style={{ height: w, background: "currentColor" }} />
        </button>
      ))}
      <span className="sep" />
      <button type="button" className="btn-icon" aria-label={t("ink.undo")} title={t("ink.undo")} disabled={!canUndo} onClick={onUndo}>
        <IconUndo />
      </button>
      <button type="button" className="btn-icon" aria-label={t("ink.close")} title={t("close.esc")} onClick={onClose}>
        <IconClose />
      </button>
    </div>
  );
}
