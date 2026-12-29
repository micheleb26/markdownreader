import type { InkStroke } from "./schema";

export interface BlockInfo {
  /** Distanza dall'inizio della pagina (px). */
  top: number;
  fingerprint: string;
}

export const fingerprintOf = (tag: string, text: string): string => `${tag.toLowerCase()}:${text.trim().replace(/\s+/g, " ").slice(0, 32)}`;

/** Indice del blocco a cui ancorare un tratto che inizia a quota `y`: l'ultimo che inizia sopra di essa. */
export function blockAt(blocks: BlockInfo[], y: number): number {
  let idx = 0;
  blocks.forEach((b, i) => {
    if (b.top <= y) idx = i;
  });
  return idx;
}

/** Trova il blocco di un tratto: lo stesso indice se l'impronta coincide, altrimenti l'unico blocco con quell'impronta. */
export function relocateBlock(stroke: Pick<InkStroke, "block" | "fingerprint">, blocks: BlockInfo[]): number | null {
  if (blocks[stroke.block]?.fingerprint === stroke.fingerprint) return stroke.block;
  const matches = blocks.map((b, i) => (b.fingerprint === stroke.fingerprint ? i : -1)).filter((i) => i >= 0);
  return matches.length === 1 ? matches[0]! : null;
}

export interface LaidOutStroke {
  stroke: InkStroke;
  /** Punti in px nel sistema della pagina; `null` se il blocco non si trova più. */
  points: [number, number][] | null;
}

export function layoutStrokes(strokes: InkStroke[], blocks: BlockInfo[], pageWidth: number): LaidOutStroke[] {
  return strokes.map((stroke) => {
    const b = relocateBlock(stroke, blocks);
    if (b === null) return { stroke, points: null };
    const top = blocks[b]!.top;
    return { stroke, points: stroke.points.map(([x, y]) => [x * pageWidth, top + y] as [number, number]) };
  });
}

/** Percorso SVG liscio (curve quadratiche fra punti medi). */
export function smoothPath(points: [number, number][]): string {
  if (points.length === 0) return "";
  const [x0, y0] = points[0]!;
  if (points.length === 1) return `M${x0} ${y0}l0.01 0`;
  let d = `M${x0.toFixed(1)} ${y0.toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i]!;
    const [nx, ny] = points[i + 1]!;
    d += `Q${x.toFixed(1)} ${y.toFixed(1)} ${((x + nx) / 2).toFixed(1)} ${((y + ny) / 2).toFixed(1)}`;
  }
  const [lx, ly] = points[points.length - 1]!;
  return `${d}L${lx.toFixed(1)} ${ly.toFixed(1)}`;
}

/** Scarta i punti troppo vicini al precedente (file più piccolo, tratto invariato a vista). */
export function thin(points: [number, number][], minDist = 1.5): [number, number][] {
  const out: [number, number][] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= minDist) out.push(p);
  }
  const lastIn = points[points.length - 1];
  if (lastIn && out[out.length - 1] !== lastIn) out.push(lastIn);
  return out;
}
