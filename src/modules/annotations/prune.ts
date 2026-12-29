/**
 * Dopo un salvataggio dall'editor: un'annotazione resta solo se il suo riferimento è certo.
 * Spostata, ambigua o con il testo/contesto cambiato → eliminata (insieme al suo appunto).
 * Confronta il documento VISUALIZZATO prima e dopo la modifica.
 */
import { BLOCK_SEPARATOR, buildTextModel } from "../search/textModel";
import { makeSelector, resolveAnchor } from "./anchor";
import { fingerprintOf, relocateBlock } from "./inkLayout";
import type { AnnotationData, InkStroke, TextAnnotation } from "./schema";

const CONTEXT = 32;

/** Posizioni delle chiavi presenti una sola volta: i punti fermi per capire se qualcosa si è mosso. */
function unique(keys: string[]): Map<string, number> {
  const count = new Map<string, number>();
  keys.forEach((k) => count.set(k, (count.get(k) ?? 0) + 1));
  return new Map(keys.map((k, i) => [k, i] as const).filter(([k]) => count.get(k) === 1));
}

/** Posizione in `after` del blocco invariato `before[i]`; `null` se cambiato, spostato o ambiguo. */
function sameBlock(before: string[], after: string[], i: number): number | null {
  const key = before[i]!;
  const places = (keys: string[]) => keys.map((k, n) => (k === key ? n : -1)).filter((n) => n >= 0);
  const was = places(before);
  const now = places(after);
  if (was.length !== now.length) return null;
  const j = now[was.indexOf(i)]!;
  // Ogni punto fermo deve stare dalla stessa parte di prima.
  const later = unique(after);
  for (const [k, p] of unique(before)) {
    const q = later.get(k);
    if (k !== key && q !== undefined && p < i !== q < j) return null;
  }
  return j;
}

/** Zona di `after` corrispondente al blocco modificato `before[i]`: fra i due punti fermi vicini. */
function gap(before: string[], after: string[], i: number): { old: [number, number]; new: [number, number] } {
  const later = unique(after);
  const fixed = [...unique(before)].filter(([k]) => later.has(k)).map(([k, p]) => [p, later.get(k)!] as const);
  const prev = fixed.filter(([p]) => p < i).sort((a, b) => b[0] - a[0])[0] ?? [-1, -1];
  const next = fixed.filter(([p]) => p > i).sort((a, b) => a[0] - b[0])[0] ?? [before.length, after.length];
  return { old: [prev[0] + 1, next[0]], new: [prev[1] + 1, next[1]] };
}

function blocksOf(root: Node): { text: string; blocks: string[]; starts: number[] } {
  const text = buildTextModel(root).text;
  const blocks = text.split(BLOCK_SEPARATOR);
  const starts: number[] = [];
  blocks.reduce((at, b) => {
    starts.push(at);
    return at + b.length + 1;
  }, 0);
  return { text, blocks, starts };
}

type Side = ReturnType<typeof blocksOf>;

function occurrences(side: Side, [from, to]: [number, number], needle: string): number[] {
  const out: number[] = [];
  for (let b = from; b < to; b++) {
    for (let at = side.blocks[b]!.indexOf(needle); at >= 0; at = side.blocks[b]!.indexOf(needle, at + 1)) out.push(side.starts[b]! + at);
  }
  return out;
}

function moveAnnotation(a: TextAnnotation, before: Side, after: Side): TextAnnotation | null {
  const at = resolveAnchor(before.text, a);
  if (!at) return null;
  const blockAt = (offset: number) => before.starts.reduce((found, s, i) => (s <= offset ? i : found), 0);
  const first = blockAt(at.start);
  const last = blockAt(at.end - 1);
  let start: number | null = null;

  const moved: (number | null)[] = [];
  for (let b = first; b <= last; b++) moved.push(sameBlock(before.blocks, after.blocks, b));
  if (moved.every((j, n) => j !== null && j === moved[0]! + n)) {
    start = after.starts[moved[0]!]! + (at.start - before.starts[first]!);
  } else if (first === last) {
    // Blocco modificato: serve la stessa citazione con lo stesso contesto, una volta sola.
    const block = before.blocks[first]!;
    const from = at.start - before.starts[first]!;
    const to = at.end - before.starts[first]!;
    const prefix = block.slice(Math.max(0, from - CONTEXT), from);
    const needle = prefix + block.slice(from, to) + block.slice(to, to + CONTEXT);
    const area = gap(before.blocks, after.blocks, first);
    const found = occurrences(after, area.new, needle);
    if (found.length === 1 && occurrences(before, area.old, needle).length === 1) start = found[0]! + prefix.length;
  }
  if (start === null) return null;
  const end = start + (at.end - at.start);
  if (after.text.slice(start, end) !== before.text.slice(at.start, at.end)) return null;
  return { ...a, start, end, selector: makeSelector(after.text, start, end) };
}

/** Impronta completa di un blocco: un disegno resta solo se il blocco non è cambiato affatto. */
const blockKey = (el: Element): string => el.outerHTML.replace(/ id="[^"]*"/g, "");
const infoOf = (el: Element) => ({ top: 0, fingerprint: fingerprintOf(el.tagName, el.textContent ?? "") });

function moveStroke(s: InkStroke, before: Element, after: Element): InkStroke | null {
  const was = [...before.children];
  const now = [...after.children];
  const i = relocateBlock(s, was.map(infoOf));
  if (i === null) return null;
  const j = sameBlock(was.map(blockKey), now.map(blockKey), i);
  return j === null ? null : { ...s, block: j, fingerprint: infoOf(now[j]!).fingerprint };
}

export function pruneAnnotations(data: AnnotationData, before: Element, after: Element): { data: AnnotationData; removed: number } {
  const a = blocksOf(before);
  const b = blocksOf(after);
  const annotations = data.annotations.map((x) => moveAnnotation(x, a, b)).filter((x) => x !== null);
  const strokes = data.strokes.map((s) => moveStroke(s, before, after)).filter((x) => x !== null);
  const removed = data.annotations.length + data.strokes.length - annotations.length - strokes.length;
  return { data: { ...data, annotations, strokes }, removed };
}
