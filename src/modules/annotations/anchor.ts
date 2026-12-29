import type { Selector, TextAnnotation } from "./schema";

const CONTEXT = 32;

export function makeSelector(text: string, start: number, end: number): Selector {
  return {
    exact: text.slice(start, end),
    prefix: text.slice(Math.max(0, start - CONTEXT), start),
    suffix: text.slice(end, end + CONTEXT),
  };
}

function commonSuffix(a: string, b: string): number {
  let n = 0;
  while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
  return n;
}
function commonPrefix(a: string, b: string): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}

/**
 * Ritrova un'annotazione nel testo corrente. Se il testo agli offset salvati coincide, li usa;
 * altrimenti cerca la citazione e sceglie l'occorrenza con il contesto più simile (poi la più vicina).
 * `null` = non più ancorabile (testo modificato).
 */
export function resolveAnchor(text: string, a: Pick<TextAnnotation, "start" | "end" | "selector">): { start: number; end: number } | null {
  const { exact, prefix, suffix } = a.selector;
  if (!exact) return null;
  if (text.slice(a.start, a.end) === exact) return { start: a.start, end: a.end };
  let best: { at: number; score: number; dist: number } | null = null;
  for (let at = text.indexOf(exact); at >= 0; at = text.indexOf(exact, at + 1)) {
    const score = commonSuffix(prefix, text.slice(Math.max(0, at - prefix.length), at)) + commonPrefix(suffix, text.slice(at + exact.length, at + exact.length + suffix.length));
    const dist = Math.abs(at - a.start);
    if (!best || score > best.score || (score === best.score && dist < best.dist)) best = { at, score, dist };
  }
  return best ? { start: best.at, end: best.at + exact.length } : null;
}
