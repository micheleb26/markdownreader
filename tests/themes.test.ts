import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_THEME, THEMES, applyTheme, isKnownTheme } from "../src/modules/themes/themes";

const css = readFileSync("src/modules/themes/themes.css", "utf8");
const VARS = ["--bg", "--fg", "--muted", "--surface", "--border", "--accent", "--code-bg", "--mark-bg"];

describe("temi", () => {
  it("espone esattamente i quattro temi richiesti", () => {
    expect(THEMES.map((t) => t.id)).toEqual(["light", "dark", "sepia", "paper"]);
  });

  it.each(["light", "dark", "sepia", "paper"])("il tema %s è definito in CSS con tutte le variabili", (id) => {
    const block = new RegExp(`\\[data-theme="${id}"\\]\\s*\\{([^}]*)\\}`).exec(css)?.[1];
    expect(block, `blocco CSS del tema ${id}`).toBeDefined();
    for (const v of VARS) {
      const inBlock = block!.includes(`${v}:`);
      const inRoot = id !== "light" && /:root,\s*\n\[data-theme="light"\]\s*\{[^}]*/.exec(css)![0].includes(`${v}:`);
      expect(inBlock || inRoot, `${id} ${v}`).toBe(true);
    }
  });

  it("i temi sono distinti: sfondi chiari/scuri/crema/carta", () => {
    const bg = (id: string) => new RegExp(`\\[data-theme="${id}"\\]\\s*\\{[^}]*--bg:\\s*(#[0-9a-f]{6})`, "i").exec(css)![1]!.toLowerCase();
    expect(new Set(["light", "dark", "sepia", "paper"].map(bg)).size).toBe(4);
    const lum = (h: string) => parseInt(h.slice(1, 3), 16) * 0.3 + parseInt(h.slice(3, 5), 16) * 0.6 + parseInt(h.slice(5, 7), 16) * 0.1;
    expect(lum(bg("dark"))).toBeLessThan(60);
    expect(lum(bg("light"))).toBeGreaterThan(240);
    expect(bg("sepia")).toMatch(/^#f/); // tonalità calda e chiara
  });

  it("il tema paper ha tipografia e impaginazione dedicate", () => {
    const block = /\[data-theme="paper"\]\s*\{([^}]*)\}/.exec(css)![1]!;
    expect(block).toMatch(/--font-body:[^;]*serif/);
    expect(block).toMatch(/--page-shadow:/);
    expect(block).toMatch(/--measure:/);
  });

  it("applyTheme imposta l'attributo e ripiega sul tema di default se sconosciuto", () => {
    const el = document.createElement("div");
    expect(applyTheme("dark", el)).toBe("dark");
    expect(el.dataset.theme).toBe("dark");
    expect(applyTheme("inesistente", el)).toBe(DEFAULT_THEME);
    expect(isKnownTheme("paper")).toBe(true);
    expect(isKnownTheme("x")).toBe(false);
  });
});
