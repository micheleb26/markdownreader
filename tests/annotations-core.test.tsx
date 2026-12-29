import { describe, expect, it } from "vitest";
import { makeSelector, resolveAnchor } from "../src/modules/annotations/anchor";
import { blockAt, fingerprintOf, layoutStrokes, relocateBlock, smoothPath, thin } from "../src/modules/annotations/inkLayout";
import { parseAnnotationData, type InkStroke } from "../src/modules/annotations/schema";
import { buildTextModel, offsetAt, offsetsOfRange, rangeFromOffsets } from "../src/modules/search/textModel";
import { renderMarkdown } from "./helpers";

describe("modello del testo e offset", () => {
  const sample = "# Titolo\n\nUn **paragrafo** con testo.\n\n- elemento uno\n- elemento due";

  it("round-trip fra Range e offset, anche attraverso elementi inline", () => {
    const { root } = renderMarkdown(sample);
    const model = buildTextModel(root);
    const start = model.text.indexOf("paragrafo con");
    const range = rangeFromOffsets(model, start, start + "paragrafo con".length)!;
    expect(range.toString()).toBe("paragrafo con");
    expect(offsetsOfRange(model, range)).toEqual({ start, end: start + "paragrafo con".length });
  });

  it("separa i blocchi e salta i separatori ai margini", () => {
    const { root } = renderMarkdown("uno\n\ndue");
    const model = buildTextModel(root);
    expect(model.text).toBe("uno\u0000due");
    const r = rangeFromOffsets(model, 0, model.text.length)!;
    expect(r.toString()).toBe("uno\ndue"); // il "\n" è lo spazio del renderer fra i due blocchi
    expect(rangeFromOffsets(model, 3, 4)).toBeNull(); // solo il separatore
  });

  it("converte selezioni con contenitore elemento (triplo clic)", () => {
    const { root } = renderMarkdown("primo\n\nsecondo");
    const model = buildTextModel(root);
    const p = root.querySelectorAll("p");
    const range = document.createRange();
    range.setStart(p[0]!, 0);
    range.setEnd(p[1]!, 0); // fine selezione all'inizio del blocco successivo
    expect(offsetsOfRange(model, range)).toEqual({ start: 0, end: 5 });
  });

  it("offsetAt restituisce null fuori dal testo", () => {
    const { root } = renderMarkdown("ciao");
    const model = buildTextModel(root);
    expect(offsetAt(model, root.querySelector("p")!.firstChild!, 2)).toBe(2);
    expect(offsetAt(model, root, 0)).toBeNull();
  });
});

describe("ancoraggio delle annotazioni", () => {
  const text = "Alfa beta gamma. Delta beta epsilon. Zeta beta eta.";

  it("usa gli offset salvati se il testo coincide", () => {
    const start = text.indexOf("beta", 20);
    const a = { start, end: start + 4, selector: makeSelector(text, start, start + 4) };
    expect(resolveAnchor(text, a)).toEqual({ start, end: start + 4 });
  });

  it("ritrova la giusta occorrenza se il testo si è spostato (contesto)", () => {
    const start = text.indexOf("beta", 20); // seconda occorrenza
    const a = { start, end: start + 4, selector: makeSelector(text, start, start + 4) };
    const edited = "INTRODUZIONE AGGIUNTA. " + text;
    const r = resolveAnchor(edited, a)!;
    expect(r.start).toBe(edited.indexOf("Delta beta") + 6);
    expect(edited.slice(r.start, r.end)).toBe("beta");
  });

  it("a parità di contesto sceglie la più vicina; senza citazione è orfana", () => {
    const a = { start: 0, end: 4, selector: { exact: "beta", prefix: "", suffix: "" } };
    expect(resolveAnchor("x beta y beta", { ...a, start: 10 })!.start).toBe(9);
    expect(resolveAnchor("niente qui", a)).toBeNull();
    expect(resolveAnchor("x", { start: 0, end: 1, selector: { exact: "", prefix: "", suffix: "" } })).toBeNull();
  });
});

describe("schema del file", () => {
  const good = {
    version: 1,
    annotations: [{ id: "a1", kind: "highlight", color: "yellow", start: 0, end: 4, selector: { exact: "Alfa", prefix: "", suffix: " b" }, note: "ok", created: "t", updated: "t" }],
    strokes: [{ id: "s1", tool: "pen", color: "red", width: 4, block: 0, fingerprint: "p:x", points: [[0.1, 2], [0.2, 3]], created: "t" }],
  };

  it("accetta dati validi", () => {
    const d = parseAnnotationData(good);
    expect(d.annotations[0]!.note).toBe("ok");
    expect(d.strokes[0]!.points).toHaveLength(2);
  });

  it("scarta le voci non valide senza perdere le altre", () => {
    const d = parseAnnotationData({
      ...good,
      annotations: [...good.annotations, { id: "x", kind: "evil", color: "yellow" }, { ...good.annotations[0], id: "y", color: "<script>" }, { ...good.annotations[0], id: "z", end: 0 }],
      strokes: [...good.strokes, { ...good.strokes[0], id: "b", points: [[NaN, 1]] }, { ...good.strokes[0], id: "c", color: "#fff" }],
    });
    expect(d.annotations.map((a) => a.id)).toEqual(["a1"]);
    expect(d.strokes.map((s) => s.id)).toEqual(["s1"]);
  });

  it("rifiuta formati sconosciuti e versioni future", () => {
    expect(() => parseAnnotationData([])).toThrow();
    expect(() => parseAnnotationData({ annotations: [] })).toThrow();
    expect(() => parseAnnotationData({ version: 99 })).toThrow("E_ANN_NEWER");
    expect(parseAnnotationData({ version: 1 })).toEqual({ version: 1, annotations: [], strokes: [] });
  });
});

describe("disegno a mano libera: ancoraggio ai blocchi", () => {
  const blocks = [
    { top: 0, fingerprint: fingerprintOf("H1", "Titolo") },
    { top: 100, fingerprint: fingerprintOf("P", "Primo paragrafo") },
    { top: 300, fingerprint: fingerprintOf("P", "Secondo paragrafo") },
  ];
  const stroke = (over: Partial<InkStroke> = {}): InkStroke => ({
    id: "s", tool: "pen", color: "red", width: 3, block: 1, fingerprint: blocks[1]!.fingerprint, points: [[0.5, 10], [0.6, 20]], created: "", ...over,
  });

  it("assegna il blocco sopra il punto di partenza", () => {
    expect(blockAt(blocks, -5)).toBe(0);
    expect(blockAt(blocks, 150)).toBe(1);
    expect(blockAt(blocks, 999)).toBe(2);
  });

  it("posiziona i punti rispetto al blocco e alla larghezza corrente", () => {
    const [laid] = layoutStrokes([stroke()], blocks, 800);
    expect(laid!.points).toEqual([[400, 110], [480, 120]]);
    // se il blocco si sposta (immagine caricata sopra) il tratto lo segue
    const moved = blocks.map((b, i) => (i >= 1 ? { ...b, top: b.top + 50 } : b));
    expect(layoutStrokes([stroke()], moved, 800)[0]!.points![0]).toEqual([400, 160]);
  });

  it("ritrova il blocco spostato per impronta, o lo dichiara orfano", () => {
    const shifted = [{ top: 0, fingerprint: "p:nuovo" }, ...blocks];
    expect(relocateBlock(stroke(), shifted)).toBe(2);
    expect(relocateBlock(stroke({ fingerprint: "p:inesistente" }), blocks)).toBeNull();
    expect(layoutStrokes([stroke({ fingerprint: "p:inesistente" })], blocks, 800)[0]!.points).toBeNull();
  });

  it("semplifica i punti e produce percorsi SVG", () => {
    expect(thin([[0, 0], [0.5, 0], [1, 0], [10, 0]], 2)).toEqual([[0, 0], [10, 0]]);
    expect(smoothPath([[0, 0], [10, 10], [20, 0]])).toMatch(/^M0\.0 0\.0Q10\.0 10\.0 15\.0 5\.0L20\.0 0\.0$/);
    expect(smoothPath([[5, 5]])).toContain("M5 5");
    expect(smoothPath([])).toBe("");
  });
});
