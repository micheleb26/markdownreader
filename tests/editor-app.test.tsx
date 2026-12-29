import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import type { Backend, MarkdownDocument } from "../src/core/types";
import { makeSelector } from "../src/modules/annotations/anchor";
import { pruneAnnotations } from "../src/modules/annotations/prune";
import type { AnnotationData } from "../src/modules/annotations/schema";
import { BackendProvider } from "../src/modules/backend/BackendContext";
import { renderStatic } from "../src/modules/editor/renderStatic";
import { buildTextModel } from "../src/modules/search/textModel";

const SOURCE = "# Titolo\n\nUn paragrafo importante da ricordare.\n\nAltro testo qui.\n";

/** Evidenziazione + appunto sulla prima occorrenza di `word` nel documento visualizzato. */
function annotate(source: string, word: string): AnnotationData {
  const text = buildTextModel(renderStatic(source)).text;
  const start = text.indexOf(word);
  const end = start + word.length;
  return {
    version: 1,
    annotations: [{ id: "a", kind: "highlight", color: "yellow", start, end, selector: makeSelector(text, start, end), note: "nota", created: "", updated: "" }],
    strokes: [],
  };
}
const prune = (data: AnnotationData, before: string, after: string) => pruneAnnotations(data, renderStatic(before), renderStatic(after));

describe("pulizia delle annotazioni dopo il salvataggio", () => {
  const data = annotate(SOURCE, "importante");

  it("resta se il suo blocco non cambia, anche se si scrive altrove", () => {
    const after = SOURCE.replace("# Titolo", "# Un titolo molto più lungo\n\nNuovo paragrafo.");
    const r = prune(data, SOURCE, after);
    expect(r.removed).toBe(0);
    const [a] = r.data.annotations;
    expect(buildTextModel(renderStatic(after)).text.slice(a!.start, a!.end)).toBe("importante");
    expect(a!.note).toBe("nota");
  });

  it("viene eliminata se la parola sparisce, anche se esiste altrove", () => {
    const before = "Una cosa importante qui.\n\nAltra cosa importante là.\n";
    expect(prune(annotate(before, "importante"), before, "Una cosa qui.\n\nAltra cosa importante là.\n").removed).toBe(1);
    expect(prune(annotate(before, "importante"), before, "Altra cosa importante là.\n").removed).toBe(1);
  });

  it("viene eliminata se il paragrafo è spostato, duplicato o il contesto cambia", () => {
    const moved = "# Titolo\n\nAltro testo qui.\n\nUn paragrafo importante da ricordare.\n";
    expect(prune(data, SOURCE, moved).removed).toBe(1);
    // duplicato accanto: non si sa più quale sia quello annotato
    expect(prune(data, SOURCE, SOURCE.replace("\n\nAltro", "\n\nUn paragrafo importante da ricordare.\n\nAltro")).removed).toBe(1);
    // duplicato altrove: l'originale è ancora al suo posto
    expect(prune(data, SOURCE, SOURCE + "\nUn paragrafo importante da ricordare.\n").removed).toBe(0);
    expect(prune(data, SOURCE, SOURCE.replace("paragrafo importante", "paragrafo poco importante")).removed).toBe(1);
  });

  it("resta se nel paragrafo si modifica un punto lontano", () => {
    const before = "Parola chiave qui, seguita da un periodo abbastanza lungo da superare il contesto. Fine.\n";
    const r = prune(annotate(before, "chiave"), before, before.replace("Fine.", "Fine davvero."));
    expect(r.removed).toBe(0);
  });

  it("un disegno resta solo se il suo blocco è invariato e non spostato", () => {
    const strokes = { version: 1, annotations: [], strokes: [{ id: "s", tool: "pen" as const, color: "red" as const, width: 4, block: 1, fingerprint: "p:Un paragrafo importante da ricor", points: [[0, 0] as [number, number]], created: "" }] };
    const kept = prune(strokes, SOURCE, "Introduzione.\n\n" + SOURCE);
    expect(kept.removed).toBe(0);
    expect(kept.data.strokes[0]!.block).toBe(2);
    expect(prune(strokes, SOURCE, SOURCE.replace("ricordare.", "ricordare!")).removed).toBe(1);
    expect(prune(strokes, SOURCE, "# Titolo\n\nAltro testo qui.\n\nUn paragrafo importante da ricordare.\n").removed).toBe(1);
  });
});

const DOC: MarkdownDocument = { path: "/docs/pippo.md", name: "pippo.md", encoding: "UTF-8", text: SOURCE };

function make(over: Partial<Backend> = {}, stored: unknown = null) {
  return {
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
    getLanguage: vi.fn(async () => ""),
    setLanguage: vi.fn(async () => undefined),
    cacheInfo: vi.fn(async () => ({ files: 0, bytes: 0 })),
    cacheClear: vi.fn(async () => ({ removed: 0, failed: 0 })),
    openExternal: vi.fn(async () => undefined),
    print: vi.fn(async () => undefined),
    loadAnnotations: vi.fn(async () => stored),
    saveAnnotations: vi.fn(async (_p: string, _d: unknown) => undefined),
    pickPdfPath: vi.fn(async (): Promise<string | null> => null),
    exportPdf: vi.fn(async () => undefined),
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
}

async function startEditing(b: ReturnType<typeof make>) {
  render(
    <BackendProvider backend={b}>
      <App />
    </BackendProvider>,
  );
  await screen.findByRole("heading", { name: "Titolo" });
  await waitFor(() => expect(b.loadAnnotations).toHaveBeenCalled());
  fireEvent.click(screen.getByRole("button", { name: "Modifica" }));
  await screen.findByRole("toolbar", { name: "Formattazione" });
  await waitFor(() => expect(document.querySelector(".ProseMirror h1")).not.toBeNull());
}

async function type(selector: string, text: string) {
  document.querySelector(selector)!.appendChild(document.createTextNode(text));
  await waitFor(() => expect((screen.getByRole("button", { name: "Salva" }) as HTMLButtonElement).disabled).toBe(false));
}
const ctrlS = () => fireEvent.keyDown(window, { key: "s", ctrlKey: true });

describe("modalità editor", () => {
  it("crea il backup all'apertura e salva il Markdown con Ctrl+S", async () => {
    const b = make();
    await startEditing(b);
    expect(b.backupDocument).toHaveBeenCalledWith("/docs/pippo.md");
    await type(".ProseMirror h1", " nuovo");
    expect(b.setUnsaved).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole("img", { name: "Modificato, non salvato" })).toBeTruthy();
    ctrlS();
    await waitFor(() => expect(b.saveDocument).toHaveBeenCalledWith("/docs/pippo.md", SOURCE.replace("Titolo", "Titolo nuovo"), SOURCE));
    await waitFor(() => expect(b.setUnsaved).toHaveBeenLastCalledWith(false));
    expect(screen.queryByRole("img", { name: "Modificato, non salvato" })).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("se il backup fallisce l'editor non si apre", async () => {
    const b = make({ backupDocument: vi.fn(async () => Promise.reject("E_BACKUP|disco pieno")) });
    render(
      <BackendProvider backend={b}>
        <App />
      </BackendProvider>,
    );
    await screen.findByRole("heading", { name: "Titolo" });
    fireEvent.click(screen.getByRole("button", { name: "Modifica" }));
    await screen.findByRole("alert");
    expect(screen.queryByRole("toolbar", { name: "Formattazione" })).toBeNull();
  });

  it("avvisa prima di eliminare annotazioni e poi salva il file laterale ripulito", async () => {
    const b = make({}, annotate(SOURCE, "importante"));
    await startEditing(b);
    await type(".ProseMirror p", " Fine.");
    // modifica lontana più di 32 caratteri: l'annotazione resta, si salva senza domande
    ctrlS();
    await waitFor(() => expect(b.saveDocument).toHaveBeenCalledTimes(1));
    const node = [...document.querySelectorAll(".ProseMirror p")][0]!;
    node.textContent = "Testo riscritto.";
    await waitFor(() => expect((screen.getByRole("button", { name: "Salva" }) as HTMLButtonElement).disabled).toBe(false));
    ctrlS();
    const dialog = await screen.findByRole("alertdialog", { name: "Annotazioni da eliminare" });
    expect(b.saveDocument).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "Salva comunque" }));
    await waitFor(() => expect(b.saveDocument).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(b.saveAnnotations).toHaveBeenLastCalledWith("/docs/pippo.md", null), { timeout: 2500 });
  });

  it("uscendo con modifiche non salvate chiede conferma", async () => {
    const b = make();
    await startEditing(b);
    await type(".ProseMirror h1", "!");
    fireEvent.click(screen.getByRole("button", { name: "Modifica" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Modifiche non salvate" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Abbandona" }));
    await screen.findByRole("heading", { name: "Titolo" });
    expect(document.querySelector(".ProseMirror")).toBeNull();
    expect(b.saveDocument).not.toHaveBeenCalled();
  });

  it("chiudendo l'applicazione con modifiche chiede se uscire o annullare", async () => {
    let requestClose = () => undefined as void;
    const b = make({
      onCloseRequested: vi.fn(async (h: () => void) => {
        requestClose = h;
        return () => undefined;
      }),
    });
    await startEditing(b);
    await type(".ProseMirror h1", "!");
    act(() => requestClose());
    let dialog = await screen.findByRole("alertdialog", { name: "Modifiche non salvate" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Annulla" }));
    expect(b.closeApp).not.toHaveBeenCalled();
    expect(document.querySelector(".ProseMirror")).not.toBeNull();
    act(() => requestClose());
    dialog = await screen.findByRole("alertdialog", { name: "Modifiche non salvate" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Esci" }));
    expect(b.closeApp).toHaveBeenCalled();
  });

  it("se il file è cambiato su disco sovrascrive solo dopo conferma", async () => {
    const save = vi.fn(async (_p: string, _t: string, expected: string | null) => (expected === null ? undefined : Promise.reject("E_DOC_CHANGED")));
    const b = make({ saveDocument: save });
    await startEditing(b);
    await type(".ProseMirror h1", "!");
    ctrlS();
    const dialog = await screen.findByRole("alertdialog", { name: "File modificato da un altro programma" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Sovrascrivi" }));
    await waitFor(() => expect(screen.queryByRole("img", { name: "Modificato, non salvato" })).toBeNull());
    expect(save).toHaveBeenLastCalledWith("/docs/pippo.md", expect.stringContaining("# Titolo!"), null);
  });
});
