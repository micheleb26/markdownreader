import { describe, expect, it } from "vitest";
import { findMatches } from "../src/modules/search/findText";
import { renderMarkdown } from "./helpers";

const texts = (rs: Range[]) => rs.map((r) => r.toString());

describe("ricerca nel testo visualizzato", () => {
  const sample = [
    "# Titolo Alfa",
    "",
    "Paragrafo con **alfa** in grassetto e Alfa maiuscolo.",
    "",
    "| Col | Val |",
    "|-----|-----|",
    "| alfa | 1 |",
    "",
    "- elenco alfa",
    "",
    "```",
    "codice alfa",
    "```",
    "",
    "[collegamento alfa](https://example.com)",
  ].join("\n");

  it("trova le occorrenze in titoli, tabelle, elenchi, codice e link, ignorando le maiuscole", () => {
    const { root } = renderMarkdown(sample);
    const { ranges, truncated } = findMatches(root, "alfa");
    expect(ranges).toHaveLength(7);
    expect(truncated).toBe(false);
    expect(texts(ranges).every((t) => t.toLowerCase() === "alfa")).toBe(true);
  });

  it("cerca il testo reso e non il sorgente Markdown", () => {
    const { root } = renderMarkdown("Testo **grassetto** qui");
    expect(findMatches(root, "**").ranges).toHaveLength(0);
    expect(texts(findMatches(root, "testo grassetto qui").ranges)).toEqual(["Testo grassetto qui"]);
  });

  it("trova frasi che attraversano elementi inline", () => {
    const { root } = renderMarkdown("una fra**se in grass**etto");
    expect(texts(findMatches(root, "frase in grassetto").ranges)).toEqual(["frase in grassetto"]);
  });

  it("non produce corrispondenze a cavallo di due blocchi", () => {
    const { root } = renderMarkdown("fine\n\ninizio");
    expect(findMatches(root, "fineinizio").ranges).toHaveLength(0);
  });

  it("gestisce assenza di risultati e query vuota", () => {
    const { root } = renderMarkdown(sample);
    expect(findMatches(root, "zzz").ranges).toHaveLength(0);
    expect(findMatches(root, "").ranges).toHaveLength(0);
    expect(findMatches(root, "   ").ranges).toHaveLength(0);
  });

  it("tronca al limite indicato", () => {
    const { root } = renderMarkdown("a ".repeat(50));
    const r = findMatches(root, "a", 10);
    expect(r.ranges).toHaveLength(10);
    expect(r.truncated).toBe(true);
  });

  it("è veloce su documenti grandi", () => {
    const big = Array.from({ length: 3000 }, (_, i) => `Paragrafo ${i} con parola-${i % 7} e altro testo di riempimento.`).join("\n\n");
    const { root } = renderMarkdown(big);
    const t0 = performance.now();
    const r = findMatches(root, "parola-3");
    const dt = performance.now() - t0;
    expect(r.ranges.length).toBeGreaterThan(400);
    expect(dt).toBeLessThan(3000);
  });
});
