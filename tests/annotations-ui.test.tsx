import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import type { Backend, MarkdownDocument } from "../src/core/types";
import { BackendProvider } from "../src/modules/backend/BackendContext";

const DOC: MarkdownDocument = {
  path: "/docs/pippo.md",
  name: "pippo.md",
  encoding: "UTF-8",
  text: "# Titolo\n\nUn paragrafo importante da ricordare.\n\nAltro testo qui.",
};

function make(over: Partial<Backend> = {}, stored: unknown = null) {
  const b = {
    openDocument: vi.fn(async () => DOC),
    pickDocument: vi.fn(async () => DOC),
    initialDocument: vi.fn(async () => DOC),
    onDocumentDropped: vi.fn(async () => () => undefined),
    recentList: vi.fn(async () => []),
    recentRemove: vi.fn(async () => undefined),
    openHelp: vi.fn(async () => undefined),
    recentClear: vi.fn(async () => undefined),
    getTheme: vi.fn(async () => "light"),
    setTheme: vi.fn(async () => undefined),
    cacheInfo: vi.fn(async () => ({ files: 0, bytes: 0 })),
    cacheClear: vi.fn(async () => ({ removed: 0, failed: 0 })),
    openExternal: vi.fn(async () => undefined),
    print: vi.fn(async () => undefined),
    loadAnnotations: vi.fn(async () => stored),
    saveAnnotations: vi.fn(async (_p: string, _d: unknown) => undefined),
    pickPdfPath: vi.fn(async (_p: string): Promise<string | null> => "C:/out/pippo.pdf"),
    exportPdf: vi.fn(async (_p: string) => undefined),
    getLanguage: vi.fn(async () => ""),
    setLanguage: vi.fn(async (_l: string) => undefined),
    backupDocument: vi.fn(async (_p: string) => undefined),
    saveDocument: vi.fn(async (_p: string, _t: string, _e: string | null) => undefined),
    setUnsaved: vi.fn(async (_u: boolean) => undefined),
    onCloseRequested: vi.fn(async (_h: () => void) => () => undefined),
    closeApp: vi.fn(async () => undefined),
    pickSavePath: vi.fn(async (_s: string, _c: string): Promise<string | null> => null),
    getSession: vi.fn(async () => ({ paths: [] as string[], active: 0 })),
    setSession: vi.fn(async (_s: { paths: string[]; active: number }) => undefined),
    getRestoreTabs: vi.fn(async () => true),
    setRestoreTabs: vi.fn(async (_r: boolean) => undefined),
    mediaUrl: (d: string, s: string) => `app://m/?doc=${d}&src=${s}`,
    ...over,
  } satisfies Backend;
  return b;
}

async function mount(b: ReturnType<typeof make>) {
  render(
    <BackendProvider backend={b}>
      <App />
    </BackendProvider>,
  );
  await screen.findByRole("heading", { name: "Titolo" });
  await waitFor(() => expect(b.loadAnnotations).toHaveBeenCalled());
}

/** Seleziona nel documento il testo indicato, come farebbe l'utente col mouse. */
function select(text: string) {
  const p = [...document.querySelectorAll("p")].find((x) => x.textContent!.includes(text))!;
  const node = p.firstChild as Text;
  const start = node.data.indexOf(text);
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, start + text.length);
  const sel = window.getSelection()!;
  sel.removeAllRanges();
  sel.addRange(range);
  fireEvent.mouseUp(document);
}

beforeEach(() => {
  Range.prototype.getBoundingClientRect = () => ({ left: 100, top: 300, right: 200, bottom: 320, width: 100, height: 20, x: 100, y: 300, toJSON() {} });
  window.getSelection()?.removeAllRanges();
  delete document.documentElement.dataset.printAnnotations;
});

describe("annotazioni di testo", () => {
  it("la selezione mostra la barra e crea un'evidenziazione salvata nel file laterale", async () => {
    const b = make();
    await mount(b);
    select("importante");
    const bubble = await screen.findByRole("toolbar", { name: /annota/i });
    fireEvent.click(within(bubble).getByRole("button", { name: "Evidenzia in verde" }));
    await waitFor(() => expect(b.saveAnnotations).toHaveBeenCalled(), { timeout: 2500 });
    const [path, data] = vi.mocked(b.saveAnnotations).mock.calls.at(-1)! as [string, { annotations: { kind: string; color: string; selector: { exact: string } }[] }];
    expect(path).toBe("/docs/pippo.md");
    expect(data.annotations).toHaveLength(1);
    expect(data.annotations[0]).toMatchObject({ kind: "highlight", color: "green", selector: { exact: "importante" } });
    expect(screen.queryByRole("toolbar", { name: /annota/i })).toBeNull();
  });

  it("sottolineatura e appunto: la nota si scrive nella finestra e finisce nel pannello", async () => {
    const b = make();
    await mount(b);
    select("ricordare");
    const bubble = await screen.findByRole("toolbar", { name: /annota/i });
    fireEvent.click(within(bubble).getByRole("button", { name: "Sottolinea" }));
    fireEvent.click(within(bubble).getByRole("button", { name: "Aggiungi appunto" }));
    const dialog = await screen.findByRole("dialog", { name: "Annotazione" });
    fireEvent.change(within(dialog).getByLabelText("Appunto"), { target: { value: "controllare la data" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Fatto" }));
    fireEvent.click(screen.getByRole("button", { name: "Annotazioni" }));
    const panel = await screen.findByRole("complementary", { name: "Annotazioni" });
    expect(within(panel).getByText("ricordare")).toBeTruthy();
    expect(within(panel).getByText("controllare la data")).toBeTruthy();
    await waitFor(() => expect(b.saveAnnotations).toHaveBeenCalled(), { timeout: 2500 });
    const data = vi.mocked(b.saveAnnotations).mock.calls.at(-1)![1] as { annotations: { note?: string }[] };
    expect(data.annotations[0]!.note).toBe("controllare la data");
  });

  it("ripristina le annotazioni salvate e segnala quelle non più ancorabili", async () => {
    const ann = (id: string, exact: string, start: number) => ({ id, kind: "highlight", color: "yellow", start, end: start + exact.length, selector: { exact, prefix: "", suffix: "" }, created: "", updated: "" });
    const b = make({}, { version: 1, annotations: [ann("a", "importante", 12), ann("b", "frase cancellata", 0)], strokes: [] });
    await mount(b);
    fireEvent.click(screen.getByRole("button", { name: "Annotazioni" }));
    const panel = await screen.findByRole("complementary", { name: "Annotazioni" });
    expect(within(panel).getByText("importante")).toBeTruthy();
    expect(within(panel).getByText(/Non ancorata/)).toBeTruthy();
  });

  it("eliminare tutte le annotazioni richiede conferma e cancella il file laterale", async () => {
    const stored = { version: 1, annotations: [{ id: "a", kind: "highlight", color: "yellow", start: 12, end: 22, selector: { exact: "importante", prefix: "", suffix: "" }, created: "", updated: "" }], strokes: [] };
    const b = make({}, stored);
    await mount(b);
    fireEvent.click(screen.getByRole("button", { name: "Annotazioni" }));
    fireEvent.click(await screen.findByRole("button", { name: "Elimina tutte le annotazioni" }));
    fireEvent.click(screen.getByRole("button", { name: "Annulla" }));
    expect(b.saveAnnotations).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Elimina tutte le annotazioni" }));
    fireEvent.click(screen.getByRole("button", { name: "Elimina" }));
    await waitFor(() => expect(b.saveAnnotations).toHaveBeenCalledWith("/docs/pippo.md", null), { timeout: 2500 });
  });

  it("un file laterale danneggiato disattiva le annotazioni e lo spiega", async () => {
    const b = make({ loadAnnotations: vi.fn(async () => { throw "Il file delle annotazioni è danneggiato (JSON non valido). Non verrà sovrascritto."; }) });
    await mount(b);
    expect((screen.getByRole("button", { name: "Disegna" }) as HTMLButtonElement).disabled).toBe(true);
    select("importante");
    expect(screen.queryByRole("toolbar", { name: /annota/i })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Annotazioni" }));
    expect((await screen.findByText(/Annotazioni disattivate/)).textContent).toMatch(/danneggiato/);
    expect(b.saveAnnotations).not.toHaveBeenCalled();
  });
});

describe("disegno a mano libera", () => {
  it("mostra e nasconde la tavolozza, con Esc per chiudere", async () => {
    await mount(make());
    fireEvent.click(screen.getByRole("button", { name: "Disegna" }));
    const palette = await screen.findByRole("toolbar", { name: "Strumenti di disegno" });
    fireEvent.click(within(palette).getByRole("button", { name: "Gomma (elimina tratti)" }));
    expect(within(palette).getByRole("button", { name: "Gomma (elimina tratti)" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("toolbar", { name: "Strumenti di disegno" })).toBeNull();
  });

  it("carica i tratti salvati e li conta nel pannello", async () => {
    const stored = { version: 1, annotations: [], strokes: [{ id: "s", tool: "pen", color: "red", width: 4, block: 0, fingerprint: "h1:Titolo", points: [[0.1, 5], [0.3, 9]], created: "" }] };
    await mount(make({}, stored));
    expect(document.querySelectorAll(".ink-layer path").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Annotazioni" }));
    expect(await screen.findByText(/1 tratto a mano libera/)).toBeTruthy();
  });
});

describe("esportazione PDF", () => {
  it("senza annotazioni esporta subito nel file scelto", async () => {
    const b = make();
    await mount(b);
    fireEvent.click(screen.getByRole("button", { name: "Esporta PDF" }));
    await waitFor(() => expect(b.exportPdf).toHaveBeenCalledWith("C:/out/pippo.pdf"));
    expect(b.pickPdfPath).toHaveBeenCalledWith("/docs/pippo.md");
    expect((await screen.findByRole("status")).textContent).toMatch(/PDF salvato: C:\/out\/pippo\.pdf/);
  });

  it("l'annullamento del dialogo di salvataggio non esporta nulla", async () => {
    const b = make({ pickPdfPath: vi.fn(async (_p: string): Promise<string | null> => null) });
    await mount(b);
    fireEvent.click(screen.getByRole("button", { name: "Esporta PDF" }));
    await waitFor(() => expect(b.pickPdfPath).toHaveBeenCalled());
    expect(b.exportPdf).not.toHaveBeenCalled();
  });

  it("con annotazioni propone di includerle; se escluse la pagina è preparata e poi ripristinata", async () => {
    const stored = { version: 1, annotations: [{ id: "a", kind: "highlight", color: "yellow", start: 12, end: 22, selector: { exact: "importante", prefix: "", suffix: "" }, created: "", updated: "" }], strokes: [] };
    let seen: string | undefined;
    const b = make({ exportPdf: vi.fn(async (_p: string) => void (seen = document.documentElement.dataset.printAnnotations)) }, stored);
    await mount(b);
    fireEvent.click(screen.getByRole("button", { name: "Esporta PDF" }));
    const dlg = await screen.findByRole("dialog", { name: "Esporta in PDF" });
    fireEvent.click(within(dlg).getByRole("checkbox"));
    fireEvent.click(within(dlg).getByRole("button", { name: "Esporta…" }));
    await waitFor(() => expect(b.exportPdf).toHaveBeenCalled());
    expect(seen).toBe("off");
    await waitFor(() => expect(document.documentElement.dataset.printAnnotations).toBeUndefined());
  });

  it("con annotazioni incluse il PDF le contiene", async () => {
    const stored = { version: 1, annotations: [{ id: "a", kind: "highlight", color: "yellow", start: 12, end: 22, selector: { exact: "importante", prefix: "", suffix: "" }, created: "", updated: "" }], strokes: [] };
    let seen: string | undefined;
    const b = make({ exportPdf: vi.fn(async (_p: string) => void (seen = document.documentElement.dataset.printAnnotations)) }, stored);
    await mount(b);
    fireEvent.click(screen.getByRole("button", { name: "Esporta PDF" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "Esporta in PDF" })).getByRole("button", { name: "Esporta…" }));
    await waitFor(() => expect(b.exportPdf).toHaveBeenCalled());
    expect(seen).toBe("on");
  });

  it("dove manca l'export nativo ripiega sulla stampa di sistema spiegandolo", async () => {
    const b = make({ pickPdfPath: vi.fn(async (_p: string): Promise<string | null> => { throw "PDF_UNSUPPORTED"; }) });
    await mount(b);
    fireEvent.click(screen.getByRole("button", { name: "Esporta PDF" }));
    await waitFor(() => expect(b.print).toHaveBeenCalled());
    expect((await screen.findByRole("status")).textContent).toMatch(/Salva come PDF/);
    expect(b.exportPdf).not.toHaveBeenCalled();
  });

  it("mostra l'errore se la scrittura del PDF fallisce", async () => {
    const b = make({ exportPdf: vi.fn(async (_p: string) => { throw "Esportazione PDF non riuscita."; }) });
    await mount(b);
    fireEvent.click(screen.getByRole("button", { name: "Esporta PDF" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/non riuscita/);
    expect(document.documentElement.dataset.printAnnotations).toBeUndefined();
  });
});
