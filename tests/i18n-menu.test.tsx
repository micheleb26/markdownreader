import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import type { Backend, MarkdownDocument } from "../src/core/types";
import { BackendProvider } from "../src/modules/backend/BackendContext";
import { DICTIONARIES, LANGUAGES, createI18n, detectLanguage } from "../src/modules/i18n";

const DOC: MarkdownDocument = { path: "/docs/a.md", name: "a.md", encoding: "UTF-8", text: "# Titolo\n\nTesto da copiare.\n\nFine." };

function make(over: Partial<Backend> = {}) {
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
    cacheInfo: vi.fn(async () => ({ files: 0, bytes: 0 })),
    cacheClear: vi.fn(async () => ({ removed: 0, failed: 0 })),
    openExternal: vi.fn(async () => undefined),
    print: vi.fn(async () => undefined),
    loadAnnotations: vi.fn(async () => null),
    saveAnnotations: vi.fn(async () => undefined),
    pickPdfPath: vi.fn(async () => null),
    exportPdf: vi.fn(async () => undefined),
    mediaUrl: () => "app://m",
    ...over,
  } satisfies Backend;
}

async function mount(b = make()) {
  render(
    <BackendProvider backend={b}>
      <App />
    </BackendProvider>,
  );
  await screen.findByRole("heading", { name: "Titolo" });
  return b;
}
const article = () => document.querySelector(".markdown-body") as HTMLElement;
const item = (name: RegExp) => screen.getByRole("menuitem", { name }) as HTMLButtonElement;

beforeEach(() => {
  window.getSelection()?.removeAllRanges();
  document.execCommand = vi.fn(() => true);
});

describe("dizionari", () => {
  const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();

  it("le sei lingue hanno tutte le chiavi, testi non vuoti e gli stessi segnaposto", () => {
    expect(LANGUAGES.map((l) => l.id)).toEqual(["en", "it", "es", "fr", "de", "pt"]);
    for (const [lang, dict] of Object.entries(DICTIONARIES)) {
      expect(Object.keys(dict), lang).toEqual(Object.keys(DICTIONARIES.en));
      for (const [k, v] of Object.entries(dict)) {
        expect(v.trim(), `${lang}.${k}`).not.toBe("");
        expect(placeholders(v), `${lang}.${k}`).toBe(placeholders(DICTIONARIES.en[k as keyof typeof dict]));
      }
    }
  });

  it("segue la lingua del sistema, con inglese come ripiego", () => {
    expect(detectLanguage(["pt-BR"])).toBe("pt");
    expect(detectLanguage(["ja-JP", "de-CH"])).toBe("de");
    expect(detectLanguage(["ja-JP"])).toBe("en");
  });

  it("traduce i codici d'errore del backend e lascia invariato il resto", () => {
    const { error } = createI18n("fr");
    expect(error("E_DOC_NOT_FILE")).toBe("Le chemin n'est pas un fichier.");
    expect(error("E_DOC_READ|os error 5")).toContain("(os error 5)");
    expect(error("messaggio del sistema")).toBe("messaggio del sistema");
    expect(error(undefined)).toBe(createI18n("fr").t("E_UNKNOWN"));
  });

  it("ogni codice E_ usato nel codice ha una traduzione", async () => {
    const { readFileSync, readdirSync, statSync } = await import("node:fs");
    const files = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(`${d}/${n}`).isDirectory() ? files(`${d}/${n}`) : [`${d}/${n}`]));
    const codes = [...files("src"), ...files("src-tauri/src")]
      .filter((f) => !f.includes("/i18n/"))
      .flatMap((f) => [...readFileSync(f, "utf8").matchAll(/"(E_[A-Z_]+)[|"]/g)].map((m) => m[1]!));
    expect(codes.length).toBeGreaterThan(20);
    for (const c of codes) expect(Object.keys(DICTIONARIES.en), c).toContain(c);
  });
});

describe("scelta della lingua", () => {
  afterEach(() => void (document.documentElement.lang = ""));

  it("usa quella salvata", async () => {
    await mount(make({ getLanguage: vi.fn(async () => "es") }));
    expect(await screen.findByRole("button", { name: "Buscar" })).toBeTruthy();
    expect(document.documentElement.lang).toBe("es");
  });

  it("si cambia subito dalle impostazioni e viene salvata", async () => {
    const b = await mount();
    fireEvent.click(screen.getByRole("button", { name: "Impostazioni" }));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "de" } });
    expect(b.setLanguage).toHaveBeenCalledWith("de");
    expect(screen.getByRole("dialog", { name: "Einstellungen" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Drucken" })).toBeTruthy();
  });

  it("la guida si apre nella lingua scelta", async () => {
    const b = await mount();
    fireEvent.click(screen.getByRole("button", { name: "Impostazioni" }));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "fr" } });
    fireEvent.click(screen.getByRole("button", { name: "Guide" }));
    expect(b.openHelp).toHaveBeenCalledWith("fr");
  });

  it("un errore già visibile segue il cambio di lingua", async () => {
    await mount(make({ openExternal: vi.fn(), pickDocument: vi.fn(async () => { throw "E_DOC_BINARY"; }) }));
    fireEvent.click(screen.getByRole("button", { name: "Apri" }));
    expect((await screen.findByRole("alert")).textContent).toContain("dati binari");
    fireEvent.click(screen.getByRole("button", { name: "Impostazioni" }));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "en" } });
    expect(screen.getByRole("alert").textContent).toContain("binary data");
  });
});

describe("selezione, copia e menu del tasto destro", () => {
  it("Ctrl+A seleziona solo il documento, senza aprire la barra di annotazione", async () => {
    await mount();
    fireEvent.keyDown(window, { key: "a", ctrlKey: true });
    fireEvent.keyUp(document, { key: "a", ctrlKey: true });
    const text = window.getSelection()!.toString();
    expect(text).toContain("Testo da copiare.");
    expect(text).toContain("Fine.");
    expect(text).not.toContain("Apri");
    expect(window.getSelection()!.getRangeAt(0).commonAncestorContainer).toBe(article());
    expect(screen.queryByRole("toolbar", { name: "Annota il testo selezionato" })).toBeNull();
  });

  it("Ctrl+A in un campo di testo resta quello nativo", async () => {
    await mount();
    fireEvent.click(screen.getByRole("button", { name: "Cerca" }));
    const input = screen.getByRole("searchbox");
    expect(fireEvent.keyDown(input, { key: "a", ctrlKey: true })).toBe(true); // non annullato
    expect(window.getSelection()!.toString()).toBe("");
    expect(fireEvent.contextMenu(input)).toBe(true);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("senza selezione «Copia» è disabilitata; «Seleziona tutto» seleziona il documento", async () => {
    await mount();
    expect(fireEvent.contextMenu(article())).toBe(false); // menu nativo soppresso
    expect(item(/^Copia/).disabled).toBe(true);
    fireEvent.click(item(/^Seleziona tutto/));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(window.getSelection()!.toString()).toContain("Testo da copiare.");

    fireEvent.contextMenu(article());
    expect(item(/^Copia/).disabled).toBe(false);
    fireEvent.click(item(/^Copia/));
    expect(document.execCommand).toHaveBeenCalledWith("copy");
  });

  it("si chiude con Esc o con un clic fuori", async () => {
    await mount();
    fireEvent.contextMenu(article());
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.contextMenu(article());
    fireEvent.mouseDown(within(document.body).getByRole("heading", { name: "Titolo" }));
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it("senza documento entrambe le voci sono disabilitate", async () => {
    const b = make({ initialDocument: vi.fn(async () => null) });
    render(
      <BackendProvider backend={b}>
        <App />
      </BackendProvider>,
    );
    fireEvent.contextMenu(await screen.findByRole("heading", { name: "Markdown Reader" }));
    expect(item(/^Seleziona tutto/).disabled).toBe(true);
    expect(item(/^Copia/).disabled).toBe(true);
  });
});
