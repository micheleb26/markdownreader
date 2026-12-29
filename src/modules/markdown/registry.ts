import type { MarkdownEngine } from "./engine";
import { reactMarkdownEngine } from "./reactMarkdownEngine";

let current: MarkdownEngine = reactMarkdownEngine;

export const getMarkdownEngine = (): MarkdownEngine => current;
/** Sostituisce il motore di rendering senza toccare backend né moduli multimediali. */
export const setMarkdownEngine = (engine: MarkdownEngine): void => {
  current = engine;
};
