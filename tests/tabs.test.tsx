import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import type { Backend, MarkdownDocument } from "../src/core/types";
import { BackendProvider } from "../src/modules/backend/BackendContext";
import { removeTabs, samePath, newTab, emptyDocument } from "../src/modules/tabs/tabs";

const docOf = (path: string): MarkdownDocument => {
  const name = path.split("/").pop()!;
  return { path, name, encoding: "UTF-8", text: `# Documento ${name}\n` };
};

function make(over: Partial<Backend> = {}) {
  let closeHandler = () => undefined as void;
  const b = {
    openDocument: vi.fn(async (p: string) => docOf(p)),
    pickDocument: vi.fn(async (): Promise<MarkdownDocument | null> => null),
    initialDocument: vi.fn(async (): Promise<MarkdownDocument | null> => null),
    onDocumentDropped: vi.fn(async (_h: (p: string) => void) => () => undefined),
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
    loadAnnotations: vi.fn(async (): Promise<unknown> => null),
    saveAnnotations: vi.fn(async (_p: string, _d: unknown) => undefined),
    pickPdfPath: vi.fn(async (): Promise<string | null> => null),
    exportPdf: vi.fn(async () => undefined),
    backupDocument: vi.fn(async (_p: string) => undefined),
    saveDocument: vi.fn(async (_p: string, _t: string, _e: string | null) => undefined),
    setUnsaved: vi.fn(async (_u: boolean) => undefined),
    onCloseRequested: vi.fn(async (h: () => void) => {
      closeHandler = h;
      return () => undefined;
    }),
    closeApp: vi.fn(async () => undefined),
    pickSavePath: vi.fn(async (_s: string, _c: string): Promise<string | null> => "/docs/copia.md"),
    getSession: vi.fn(async () => ({ paths: ["/docs/a.md", "/docs/b.md", "/docs/c.md"], active: 1 })),
    setSession: vi.fn(async (_s: { paths: string[]; active: number }) => undefined),
    getRestoreTabs: vi.fn(async () => true),
    setRestoreTabs: vi.fn(async (_r: boolean) => undefined),
    mediaUrl: (d: string, s: string) => `app://m/?doc=${d}&src=${s}`,
    ...over,
  } satisfies Backend;
  return Object.assign(b, { requestClose: () => act(() => closeHandler()) });
}

const mount = (b: Backend) =>
  render(
    <BackendProvider backend={b}>
      <App />
    </BackendProvider>,
  );
const tabNames = () => screen.queryAllByRole("tab").map((t) => t.textContent);
const selected = () => screen.getByRole("tab", { selected: true }).textContent;
const heading = (name: string) => screen.findByRole("heading", { name: `Documento ${name}` });

async function typeInEditor(text: string) {
  await waitFor(() => expect(document.querySelector(".editor:not([hidden]) .ProseMirror")).not.toBeNull());
  document.querySelector(".editor:not([hidden]) .ProseMirror > *")!.appendChild(document.createTextNode(text));
  await screen.findByRole("img", { name: "Modificato, non salvato" });
}

describe("schede", () => {
  it("toglie le schede passando alla vicina", () => {
    const [a, b, c] = [newTab(emptyDocument()), newTab(emptyDocument()), newTab(emptyDocument())];
    const state = { tabs: [a, b, c], active: b.id };
    expect(removeTabs(state, [b.id]).active).toBe(c.id);
    expect(removeTabs(state, [b.id, c.id]).active).toBe(a.id);
    expect(removeTabs(state, [a.id]).active).toBe(b.id);
    expect(removeTabs(state, [a.id, b.id, c.id]).active).toBeNull();
    expect(samePath("C:\\A\\x.md", "c:\\a\\X.md")).toBe(true);
    expect(samePath("/a/x.md", "/a/X.md")).toBe(false);
    expect(samePath("", "")).toBe(false);
  });

  it("all'avvio riapre le schede salvate, salta quelle sparite e ricorda la scelta", async () => {
    const b = make({ openDocument: vi.fn(async (p: string) => (p.endsWith("c.md") ? Promise.reject("E_DOC_NOT_FOUND") : docOf(p))) });
    mount(b);
    await heading("b.md");
    expect(tabNames()).toEqual(["a.md", "b.md"]);
    await waitFor(() => expect(b.setSession).toHaveBeenLastCalledWith({ paths: ["/docs/a.md", "/docs/b.md"], active: 1 }));
    fireEvent.click(screen.getByRole("tab", { name: "a.md" }));
    await heading("a.md");
    await waitFor(() => expect(b.setSession).toHaveBeenLastCalledWith({ paths: ["/docs/a.md", "/docs/b.md"], active: 0 }));
  });

  it("senza la spunta non riapre nulla; il file di avvio si apre comunque", async () => {
    const b = make({ getRestoreTabs: vi.fn(async () => false), initialDocument: vi.fn(async () => docOf("/docs/z.md")) });
    mount(b);
    await heading("z.md");
    expect(tabNames()).toEqual(["z.md"]);
    expect(b.getSession).not.toHaveBeenCalled();
  });

  it("non riapre due volte un file e si ferma a dieci schede", async () => {
    const b = make({ getSession: vi.fn(async () => ({ paths: Array.from({ length: 10 }, (_, i) => `/docs/${i}.md`), active: 0 })), pickDocument: vi.fn(async () => docOf("/docs/3.md")) });
    mount(b);
    await heading("0.md");
    expect(tabNames()).toHaveLength(10);
    fireEvent.click(screen.getByRole("button", { name: "Apri" }));
    await heading("3.md");
    expect(tabNames()).toHaveLength(10);
    vi.mocked(b.pickDocument).mockResolvedValue(docOf("/docs/altro.md"));
    fireEvent.click(screen.getByRole("button", { name: "Apri" }));
    await screen.findByText(/al massimo 10 schede/);
    expect(tabNames()).toHaveLength(10);
    expect((screen.getAllByRole("button", { name: "Nuovo documento" })[0] as HTMLButtonElement).disabled).toBe(true);
  });

  it("chiude a sinistra, a destra e tutte dal menu della scheda", async () => {
    const b = make({ getSession: vi.fn(async () => ({ paths: ["/d/a.md", "/d/b.md", "/d/c.md", "/d/e.md"], active: 1 })) });
    mount(b);
    await heading("b.md");
    const menu = (tab: string, item: string) => {
      fireEvent.contextMenu(screen.getByRole("tab", { name: tab }));
      fireEvent.click(screen.getByRole("menuitem", { name: item }));
    };
    menu("c.md", "Chiudi schede a destra");
    expect(tabNames()).toEqual(["a.md", "b.md", "c.md"]);
    menu("b.md", "Chiudi schede a sinistra");
    expect(tabNames()).toEqual(["b.md", "c.md"]);
    fireEvent.click(screen.getByRole("button", { name: "Chiudi b.md" }));
    expect(selected()).toBe("c.md");
    menu("c.md", "Chiudi tutte le schede");
    expect(tabNames()).toEqual([]);
    await waitFor(() => expect(b.setSession).toHaveBeenLastCalledWith({ paths: [], active: 0 }));
  });

  it("nuovo documento: foglio bianco nell'editor, salvataggio con nome", async () => {
    const b = make({ getSession: vi.fn(async () => ({ paths: [], active: 0 })) });
    mount(b);
    await waitFor(() => expect(b.setSession).toHaveBeenCalled());
    fireEvent.keyDown(window, { key: "n", ctrlKey: true });
    expect(tabNames()).toEqual(["Senza titolo"]);
    await typeInEditor("Ciao");
    expect(b.backupDocument).not.toHaveBeenCalled();
    // nell'editor non ci sono più bottoni di salvataggio o chiusura
    const toolbar = within(screen.getByRole("toolbar", { name: "Formattazione" }));
    expect(toolbar.queryByRole("button", { name: /Salva|Chiudi/ })).toBeNull();
    // il «Salva» in alto, su un documento nuovo, chiede il nome
    fireEvent.click(screen.getByRole("button", { name: "Salva" }));
    await waitFor(() => expect(b.saveDocument).toHaveBeenCalledWith("/docs/copia.md", "Ciao\n", null));
    expect(b.pickSavePath).toHaveBeenCalledWith("Senza titolo.md", "");
    await waitFor(() => expect(tabNames()).toEqual(["copia.md"]));
    expect(screen.queryByRole("img", { name: "Modificato, non salvato" })).toBeNull();
    expect((screen.getByRole("button", { name: "Salva" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Salva con nome…" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("le modifiche restano cambiando scheda e la chiusura della scheda chiede conferma", async () => {
    const b = make();
    mount(b);
    await heading("b.md");
    fireEvent.click(screen.getByRole("button", { name: "Modifica" }));
    await typeInEditor(" nuovo");
    fireEvent.click(screen.getByRole("tab", { name: "a.md" }));
    await heading("a.md");
    fireEvent.click(screen.getByRole("tab", { name: /b\.md/ }));
    expect(document.querySelector(".editor:not([hidden])")!.textContent).toContain("Documento b.md nuovo");
    fireEvent.click(screen.getByRole("button", { name: "Chiudi b.md" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Modifiche non salvate" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Annulla" }));
    expect(tabNames()).toHaveLength(3);
    expect(b.setUnsaved).toHaveBeenLastCalledWith(true);
  });

  it("senza riapertura, chiudendo con più schede chiede: tutto o solo la scheda", async () => {
    const b = make({ getRestoreTabs: vi.fn(async () => false), pickDocument: vi.fn(async () => docOf("/d/a.md")) });
    mount(b);
    await waitFor(() => expect(b.setSession).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Apri" }));
    await heading("a.md");
    vi.mocked(b.pickDocument).mockResolvedValue(docOf("/d/b.md"));
    fireEvent.click(screen.getByRole("button", { name: "Apri" }));
    await heading("b.md");
    await waitFor(() => expect(b.setUnsaved).toHaveBeenLastCalledWith(true));
    b.requestClose();
    let dialog = await screen.findByRole("alertdialog", { name: "Ci sono più schede aperte" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Solo la scheda" }));
    expect(tabNames()).toEqual(["a.md"]);
    expect(b.closeApp).not.toHaveBeenCalled();
    await waitFor(() => expect(b.setUnsaved).toHaveBeenLastCalledWith(false));
    vi.mocked(b.pickDocument).mockResolvedValue(docOf("/d/b.md"));
    fireEvent.click(screen.getByRole("button", { name: "Apri" }));
    await heading("b.md");
    b.requestClose();
    dialog = await screen.findByRole("alertdialog", { name: "Ci sono più schede aperte" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Chiudi tutto" }));
    expect(b.closeApp).toHaveBeenCalled();
  });

  it("l'opzione si cambia dalle impostazioni", async () => {
    const b = make();
    mount(b);
    await heading("b.md");
    fireEvent.click(screen.getByRole("button", { name: "Impostazioni" }));
    const box = screen.getByRole("checkbox", { name: "Riapri le schede all'avvio" }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(b.setRestoreTabs).toHaveBeenCalledWith(false);
  });
});
