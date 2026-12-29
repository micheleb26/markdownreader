import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/modules/print/print.css", "utf8");

describe("stile di stampa", () => {
  it("è confinato in @media print", () => {
    const outside = css.replace(/\/\*[\s\S]*?\*\//g, "").trim();
    expect(outside.startsWith("@media print")).toBe(true);
  });

  it("nasconde i controlli dell'interfaccia", () => {
    for (const sel of [".toolbar", ".search-bar", ".dialog-backdrop", ".popover", ".video-start"]) {
      expect(css).toContain(sel);
    }
    expect(css).toMatch(/\.toolbar[^{]*\{\s*display:\s*none\s*!important/);
  });

  it("ripristina colori da stampa indipendenti dal tema", () => {
    expect(css).toMatch(/\[data-theme\]/);
    expect(css).toMatch(/--bg:\s*#fff/);
    expect(css).toMatch(/--fg:\s*#000/);
  });

  it("sblocca l'altezza per l'impaginazione su più pagine", () => {
    expect(css).toMatch(/overflow:\s*visible\s*!important/);
    expect(css).toMatch(/height:\s*auto\s*!important/);
  });

  it("evita di spezzare tabelle, immagini e blocchi di codice", () => {
    const m = /(\.markdown-body pre[^{]*)\{\s*break-inside:\s*avoid/.exec(css);
    expect(css).toMatch(/break-inside:\s*avoid/);
    expect(m?.[1]).toContain("table");
    expect(m?.[1]).toContain("img");
    expect(css).toMatch(/break-after:\s*avoid/);
  });

  it("i video non si riproducono in stampa: resta una rappresentazione statica", () => {
    expect(css).toMatch(/\.video-element\s*\{\s*display:\s*none/);
    expect(css).toMatch(/\.video-print-fallback\s*\{\s*display:\s*block/);
  });
});
