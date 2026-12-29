/**
 * Fedeltà del Markdown: il documento si divide in blocchi di primo livello e, al salvataggio,
 * i blocchi non toccati vengono ricopiati IDENTICI dall'originale. Solo quelli modificati
 * vengono riscritti dall'editor. Modulo puro (nessuna dipendenza dall'editor).
 */
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";

export interface Segment {
  /** "raw" = non modificabile visualmente, conservato così com'è. */
  kind: "edit" | "raw";
  start: number;
  end: number;
  source: string;
}

interface MdNode {
  type: string;
  children?: MdNode[];
  position?: { start: { offset?: number }; end: { offset?: number } };
}

const RAW_TOP = new Set(["html", "definition", "footnoteDefinition", "yaml", "toml"]);
// Riferimenti a definizioni altrove nel file: riscriverli li romperebbe.
const RAW_INSIDE = new Set(["linkReference", "imageReference", "footnoteReference"]);
const FRONT_MATTER = /^---[ \t]*\n[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?=\n|$)/;

const contains = (n: MdNode): boolean => RAW_INSIDE.has(n.type) || (n.children?.some(contains) ?? false);

/** Divide un sorgente (con fine riga LF) in blocchi di primo livello. */
export function splitBlocks(source: string): Segment[] {
  const out: Segment[] = [];
  const front = FRONT_MATTER.exec(source)?.[0] ?? "";
  if (front) out.push({ kind: "raw", start: 0, end: front.length, source: front });
  // Il front matter si sostituisce con righe vuote per non spostare gli offset.
  const body = front.replace(/[^\n]/g, " ") + source.slice(front.length);
  const tree = unified().use(remarkParse).use(remarkGfm).parse(body) as unknown as MdNode;
  for (const node of tree.children ?? []) {
    let start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) continue;
    // L'indentazione iniziale fa parte del blocco (codice indentato).
    while (start > 0 && (source[start - 1] === " " || source[start - 1] === "\t")) start--;
    const kind = RAW_TOP.has(node.type) || contains(node) ? "raw" : "edit";
    out.push({ kind, start, end, source: source.slice(start, end) });
  }
  return out;
}

/** Sottosequenza comune più lunga: per ogni elemento di `b`, l'indice in `a` oppure `null`. */
export function matchSequences(a: string[], b: string[]): (number | null)[] {
  const result: (number | null)[] = new Array(b.length).fill(null);
  let lo = 0;
  while (lo < a.length && lo < b.length && a[lo] === b[lo]) {
    result[lo] = lo;
    lo++;
  }
  let ha = a.length;
  let hb = b.length;
  while (ha > lo && hb > lo && a[ha - 1] === b[hb - 1]) result[--hb] = --ha;
  const n = ha - lo;
  const m = hb - lo;
  if (n === 0 || m === 0) return result;
  const table = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i]![j] = a[lo + i] === b[lo + j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
  }
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (a[lo + i] === b[lo + j]) {
      result[lo + j] = lo + i;
      i++;
      j++;
    } else if (table[i + 1]![j]! >= table[i]![j + 1]!) i++;
    else j++;
  }
  return result;
}

export interface OriginalNode {
  /** Impronta strutturale del nodo dell'editor. */
  key: string;
  segment: number;
}

export interface EditedNode {
  key: string;
  /** Markdown del nodo riscritto dall'editor ("" = nodo vuoto, da ignorare). */
  write(): string;
}

/** Ricompone il documento: originale dove non è cambiato nulla, riscrittura altrove. */
export function mergeBlocks(source: string, segments: Segment[], original: OriginalNode[], edited: EditedNode[]): string {
  const match = matchSequences(
    original.map((o) => o.key),
    edited.map((e) => e.key),
  );
  const sizes = new Map<number, number>();
  original.forEach((o) => sizes.set(o.segment, (sizes.get(o.segment) ?? 0) + 1));

  const pieces: { segment: number | null; text: string }[] = [];
  for (let i = 0; i < edited.length; ) {
    const at = match[i];
    if (at != null) {
      const segment = original[at]!.segment;
      const size = sizes.get(segment)!;
      // Il blocco si ricopia solo se tutti i suoi nodi sono intatti e contigui.
      const whole = (at === 0 || original[at - 1]!.segment !== segment) && Array.from({ length: size }, (_, k) => match[i + k] === at + k).every(Boolean);
      if (whole) {
        pieces.push({ segment, text: segments[segment]!.source });
        i += size;
        continue;
      }
    }
    const text = edited[i]!.write().replace(/\n+$/, "");
    if (text) pieces.push({ segment: null, text });
    i++;
  }
  if (pieces.length === 0) return "";

  let out = "";
  pieces.forEach((p, i) => {
    const prev = pieces[i - 1];
    if (!prev) out = p.segment === 0 ? source.slice(0, segments[0]!.start) : "";
    else if (prev.segment !== null && p.segment === prev.segment + 1) out += source.slice(segments[prev.segment]!.end, segments[p.segment]!.start);
    else out += "\n\n";
    out += p.text;
  });
  const last = pieces[pieces.length - 1]!.segment;
  if (last === segments.length - 1) out += source.slice(segments[last]!.end);
  else if (source.endsWith("\n") || segments.length === 0) out += "\n";
  return out;
}
