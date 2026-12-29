import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import type { Backend, MarkdownDocument, RecentEntry } from "../src/core/types";
import { BackendProvider } from "../src/modules/backend/BackendContext";

const DOC: MarkdownDocument = {
  path: "/docs/guida.md",
  name: "guida.md",
  encoding: "UTF-8",
  text: "# Guida\n\nTesto con alfa e Alfa.\n\n![img](pic.png)\n\n[altro](altro.md)\n\n[web](https://example.com)",
};

function fakeBackend(over: Partial<Backend> = {}) {
  let recents: RecentEntry[] = [
    { path: "/docs/guida.md", name: "guida.md", opened_at: 1_700_000_000 },
    { path: "/docs/altro.md", name: "altro.md", opened_at: 1_600_000_000 },
  ];
  let drop: (p: string) => void = () => undefined;
  const b = {
    openDocument: vi.fn(async (path: string) => {
      if (path.includes("mancante")) throw "Il file non esiste: potrebbe essere stato spostato, rinominato o eliminato.";
      return { ...DOC, path, name: path.split("/").pop()! };
    }),
    pickDocument: vi.fn(async () => DOC),
    initialDocument: vi.fn(async () => null),
    onDocumentDropped: vi.fn(async (h: (p: string) => void) => {
      drop = h;
      return () => undefined;
    }),
    recentList: vi.fn(async () => recents),
    recentRemove: vi.fn(async (p: string) => void (recents = recents.filter((r) => r.path !== p))),
    openHelp: vi.fn(async () => undefined),
    recentClear: vi.fn(async () => void (recents = [])),
    getTheme: vi.fn(async () => "sepia"),
    setTheme: vi.fn(async () => undefined),
    cacheInfo: vi.fn(async () => ({ files: 3, bytes: 4096 })),
    cacheClear: vi.fn(async () => ({ removed: 3, failed: 0 })),
    openExternal: vi.fn(async () => undefined),
    print: vi.fn(async () => undefined),
    loadAnnotations: vi.fn(async (_p: string): Promise<unknown> => null),
    saveAnnotations: vi.fn(async (_p: string, _d: unknown) => undefined),
    pickPdfPath: vi.fn(async (_p: string): Promise<string | null> => "C:/out/guida.pdf"),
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
  return { backend: b, dropFile: (p: string) => drop(p) };
}

async function mount(over: Partial<Backend> = {}) {
  const f = fakeBackend(over);
  render(
    <BackendProvider backend={f.backend}>
      <App />
    </BackendProvider>,
  );
  await waitFor(() => expect(f.backend.getTheme).toHaveBeenCalled());
  return f;
}

const open = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Apri" }));
  await screen.findByRole("heading", { name: "Guida" });
};

beforeEach(() => {
  document.documentElement.dataset.theme = "light";
});

describe("apertura documenti", () => {
  it("mostra lo stato iniziale e apre un documento dal dialogo nativo", async () => {
    const { backend } = await mount();
    expect(screen.getByText(/trascinalo/i)).toBeTruthy();
    await open();
    expect(backend.pickDocument).toHaveBeenCalled();
    expect(screen.getByText("guida.md", { selector: ".tab .name" })).toBeTruthy();
  });

  it("apre il documento trascinato nella finestra", async () => {
    const { dropFile } = await mount();
    await act(async () => dropFile("/docs/dropped.md"));
    await screen.findByRole("heading", { name: "Guida" });
    expect(screen.getByText("dropped.md", { selector: ".tab .name" })).toBeTruthy();
  });

  it("mostra un errore comprensibile se l'apertura fallisce, senza bloccarsi", async () => {
    const { dropFile } = await mount();
    await act(async () => dropFile("/docs/mancante.md"));
    expect((await screen.findByRole("alert")).textContent).toMatch(/non esiste/);
    fireEvent.click(screen.getByRole("button", { name: "Chiudi" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("apre il documento passato come argomento all'avvio", async () => {
    await mount({ initialDocument: vi.fn(async () => DOC) });
    await screen.findByRole("heading", { name: "Guida" });
  });

  it("le immagini passano dal backend con percorso relativo al documento", async () => {
    await mount();
    await open();
    expect((document.querySelector(".media-image") as HTMLImageElement).src).toBe("app://m/?doc=/docs/guida.md&src=pic.png");
  });
});

describe("collegamenti", () => {
  it("un link esterno si apre tramite il backend; uno relativo .md apre il documento", async () => {
    const { backend } = await mount();
    await open();
    fireEvent.click(screen.getByRole("link", { name: "web" }));
    expect(backend.openExternal).toHaveBeenCalledWith("https://example.com");
    fireEvent.click(screen.getByRole("link", { name: "altro" }));
    await waitFor(() => expect(backend.openDocument).toHaveBeenCalledWith("/docs/altro.md"));
  });
});

describe("temi", () => {
  it("applica il tema salvato all'avvio e salva la nuova scelta", async () => {
    const { backend } = await mount();
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("sepia"));
    expect(screen.getByRole("radio", { name: "Seppia / Caldo" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Carta" }));
    expect(document.documentElement.dataset.theme).toBe("paper");
    expect(backend.setTheme).toHaveBeenCalledWith("paper");
  });
});

describe("ricerca", () => {
  it("Ctrl+F apre la ricerca, conta le corrispondenze, naviga e ESC chiude", async () => {
    await mount();
    await open();
    fireEvent.keyDown(window, { key: "f", ctrlKey: true });
    const input = await screen.findByLabelText("Cerca nel documento");
    fireEvent.change(input, { target: { value: "alfa" } });
    await waitFor(() => expect(screen.getByText("1 di 2")).toBeTruthy());
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByText("2 di 2")).toBeTruthy();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByText("1 di 2")).toBeTruthy();
    fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
    expect(screen.getByText("2 di 2")).toBeTruthy();
    fireEvent.change(input, { target: { value: "zzz" } });
    await waitFor(() => expect(screen.getByText("Nessun risultato")).toBeTruthy());
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByLabelText("Cerca nel documento")).toBeNull();
  });

  it("anche Cmd+F (macOS) apre la ricerca", async () => {
    await mount();
    await open();
    fireEvent.keyDown(window, { key: "f", metaKey: true });
    expect(await screen.findByLabelText("Cerca nel documento")).toBeTruthy();
  });
});

describe("documenti recenti", () => {
  const openMenu = async () => {
    fireEvent.click(screen.getByRole("button", { name: /^recenti/i }));
    return screen.findByRole("menu", { name: /recenti/i });
  };

  it("riapre una voce e aggiorna l'elenco", async () => {
    const { backend } = await mount();
    const menu = await openMenu();
    fireEvent.click(within(menu).getByText("altro.md"));
    await waitFor(() => expect(backend.openDocument).toHaveBeenCalledWith("/docs/altro.md"));
  });

  it("segnala un documento non più disponibile senza errori fatali", async () => {
    const { backend } = await mount();
    vi.mocked(backend.recentList).mockResolvedValue([{ path: "/x/mancante.md", name: "mancante.md", opened_at: 1 }]);
    fireEvent.click(screen.getByRole("button", { name: /^recenti/i }));
    fireEvent.click(await screen.findByText("mancante.md"));
    expect((await screen.findByRole("alert")).textContent).toMatch(/non esiste/);
  });

  it("rimuove una singola voce senza toccare le altre", async () => {
    const { backend } = await mount();
    const menu = await openMenu();
    fireEvent.click(within(menu).getByRole("button", { name: /rimuovi altro\.md/i }));
    await waitFor(() => expect(backend.recentRemove).toHaveBeenCalledWith("/docs/altro.md"));
    await waitFor(() => expect(screen.queryByText("altro.md")).toBeNull());
    expect(screen.getByText("guida.md")).toBeTruthy();
  });

  it("svuota l'elenco solo dopo conferma", async () => {
    const { backend } = await mount();
    const menu = await openMenu();
    fireEvent.click(within(menu).getByRole("button", { name: "Svuota elenco" }));
    expect(backend.recentClear).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Annulla" }));
    expect(backend.recentClear).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("menu")).getByRole("button", { name: "Svuota elenco" }));
    fireEvent.click(screen.getByRole("button", { name: "Svuota" }));
    await waitFor(() => expect(backend.recentClear).toHaveBeenCalled());
  });
});

describe("impostazioni e cache", () => {
  it("cancella la cache solo dopo conferma, senza toccare storico né preferenze", async () => {
    const { backend } = await mount();
    fireEvent.click(screen.getByRole("button", { name: "Impostazioni" }));
    await screen.findByText(/3 file, 4\.0 KB/);
    fireEvent.click(screen.getByRole("button", { name: "Cancella cache" }));
    expect(backend.cacheClear).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Annulla" }));
    expect(backend.cacheClear).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancella cache" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancella" }));
    await waitFor(() => expect(backend.cacheClear).toHaveBeenCalled());
    expect((await screen.findByRole("status")).textContent).toMatch(/3 file eliminati/);
    expect(backend.recentClear).not.toHaveBeenCalled();
    expect(backend.setTheme).not.toHaveBeenCalled();
  });

  it("segnala i file in uso non eliminati", async () => {
    await mount({ cacheClear: vi.fn(async () => ({ removed: 2, failed: 1 })) });
    fireEvent.click(screen.getByRole("button", { name: "Impostazioni" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancella cache" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancella" }));
    expect((await screen.findByRole("status")).textContent).toMatch(/1 file in uso/);
  });
});

describe("stampa", () => {
  it("usa la stampa nativa e richiede un documento aperto", async () => {
    const { backend } = await mount();
    expect((screen.getByRole("button", { name: "Stampa" }) as HTMLButtonElement).disabled).toBe(true);
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Stampa" }));
    expect(backend.print).toHaveBeenCalled();
  });
});

describe("guida e informazioni", () => {
  it("l'iconcina apre direttamente la guida", async () => {
    const { backend } = await mount();
    fireEvent.click(screen.getByRole("button", { name: "Guida" }));
    expect(backend.openHelp).toHaveBeenCalledWith("it");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("le impostazioni mostrano versione e autore", async () => {
    const { backend } = await mount();
    fireEvent.click(screen.getByRole("button", { name: "Impostazioni" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("0.1.0");
    expect(dialog.textContent).toContain("michele.b26");
    fireEvent.click(within(dialog).getByRole("link"));
    expect(backend.openExternal).toHaveBeenCalledWith("https://github.com/micheleb26/markdownreader");
  });
});
