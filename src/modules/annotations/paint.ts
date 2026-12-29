/** Evidenziazione delle annotazioni con la CSS Custom Highlight API (il DOM di React non viene modificato). */
interface Registry {
  set(name: string, h: unknown): void;
  delete(name: string): void;
}

const PREFIX = "ann-";
let painted = new Set<string>();

function registry(): { reg: Registry; Highlight: new (...r: Range[]) => unknown } | null {
  const reg = (globalThis.CSS as unknown as { highlights?: Registry } | undefined)?.highlights;
  const Highlight = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
  return reg && Highlight ? { reg, Highlight } : null;
}

export interface PaintItem {
  kind: "highlight" | "underline";
  color: string;
  range: Range;
  hasNote: boolean;
}

export function paintAnnotations(items: PaintItem[]): void {
  const r = registry();
  if (!r) return;
  clearAnnotationHighlights();
  const groups = new Map<string, Range[]>();
  for (const it of items) {
    for (const name of [`${PREFIX}${it.kind}-${it.color}`, ...(it.hasNote ? [`${PREFIX}has-note`] : [])]) {
      groups.set(name, [...(groups.get(name) ?? []), it.range]);
    }
  }
  for (const [name, ranges] of groups) {
    r.reg.set(name, new r.Highlight(...ranges));
    painted.add(name);
  }
}

export function clearAnnotationHighlights(): void {
  const r = registry();
  if (r) for (const name of painted) r.reg.delete(name);
  painted = new Set();
}
