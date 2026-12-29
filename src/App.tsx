import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { MarkdownDocument, RecentEntry } from "./core/types";
import { useBackend } from "./modules/backend/BackendContext";
import { classifyLink } from "./modules/documents/links";
import { MarkdownView } from "./modules/markdown/MarkdownView";
import type { RenderContext } from "./modules/markdown/engine";
import { MediaBlock } from "./modules/media/MediaBlock";
import { MediaProvider, type MediaResolver } from "./modules/media/MediaContext";
import { RecentMenu } from "./modules/recent/RecentMenu";
import { SearchBar } from "./modules/search/SearchBar";
import { useSearch } from "./modules/search/useSearch";
import { SettingsDialog } from "./modules/settings/SettingsDialog";
import { ThemePicker } from "./modules/themes/ThemePicker";
import { DEFAULT_THEME, applyTheme } from "./modules/themes/themes";
import { IconClock, IconEdit, IconNew, IconNotes, IconOpen, IconPdf, IconPen, IconPrint, IconSave, IconSaveAs, IconSearch, IconInfo, IconSettings } from "./modules/ui/icons";
import { AnnotationPanel } from "./modules/annotations/AnnotationPanel";
import { NotePopover } from "./modules/annotations/NotePopover";
import { PrintNotes } from "./modules/annotations/PrintNotes";
import { SelectionBubble } from "./modules/annotations/SelectionBubble";
import { DrawPalette } from "./modules/annotations/ink/DrawPalette";
import { InkLayer } from "./modules/annotations/ink/InkLayer";
import { clearAnnotationHighlights } from "./modules/annotations/paint";
import { useAnnotationController } from "./modules/annotations/useAnnotationController";
import { pruneAnnotations } from "./modules/annotations/prune";
import { MarkdownEditor, type MarkdownEditorRef } from "./modules/editor/MarkdownEditor";
import { renderStatic } from "./modules/editor/renderStatic";
import { exportDocumentPdf } from "./modules/pdf/exportPdf";
import { PdfDialog } from "./modules/pdf/PdfDialog";
import { TabBar } from "./modules/tabs/TabBar";
import { MAX_TABS, emptyDocument, newTab, removeTabs, samePath, useTabs, type Tab } from "./modules/tabs/tabs";
import { ConfirmDialog } from "./modules/ui/ConfirmDialog";
import { ContextMenu } from "./modules/ui/ContextMenu";
import { copySelection, hasSelection, isTextField, selectContents } from "./modules/ui/clipboard";
import { I18nContext, createI18n, detectLanguage, isLang, type MessageKey } from "./modules/i18n";

type Panel = "recent" | "settings" | null;

interface Question {
  title: MessageKey;
  message: MessageKey;
  params?: Record<string, string>;
  note?: MessageKey;
  confirm: MessageKey;
  run(): void;
  secondary?: { label: MessageKey; run(): void };
}

// Errori e avvisi si conservano non tradotti: così seguono il cambio di lingua.
const errorText = (e: unknown): string => (typeof e === "string" ? e : e instanceof Error ? e.message : "E_UNKNOWN");

export function App() {
  const backend = useBackend();
  const tabs = useTabs();
  const { tabs: list, active: activeId } = tabs.state;
  const activeTab = list.find((x) => x.id === activeId) ?? null;
  const doc = activeTab?.doc ?? null;
  const editing = activeTab?.editing ?? false;
  /** Percorso del documento attivo; `undefined` se nuovo o assente. */
  const docPath = doc?.path || undefined;
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState(DEFAULT_THEME);
  const [recents, setRecents] = useState<RecentEntry[]>([]);
  const [panel, setPanel] = useState<Panel>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<{ key: MessageKey; params?: Record<string, string> } | null>(null);
  /** Scelta dell'utente; "" = lingua del sistema. */
  const [language, setLanguage] = useState("");
  const [menu, setMenu] = useState<{ x: number; y: number; canCopy: boolean } | null>(null);
  const i18n = useMemo(() => createI18n(isLang(language) ? language : detectLanguage()), [language]);
  const { t } = i18n;
  const [pdfDialog, setPdfDialog] = useState(false);
  const [confirmAnnClear, setConfirmAnnClear] = useState(false);
  const articleRef = useRef<HTMLElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const readerRef = useRef<HTMLDivElement>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const editors = useRef(new Map<string, MarkdownEditorRef>());
  const scrolls = useRef(new Map<string, number>());
  const [restoreTabs, setRestoreTabs] = useState(true);
  /** Le schede salvate si scrivono solo dopo averle riaperte. */
  const [restored, setRestored] = useState(false);
  const intercepting = useRef(false);
  const search = useSearch(articleRef, doc);
  // `search` cambia a ogni disegno: le funzioni di scheda devono restare stabili.
  const closeSearch = useRef(search.close);
  closeSearch.current = search.close;
  // Uscendo dall'editor il documento viene ridisegnato: le evidenziazioni vanno riapplicate.
  const contentKey = useMemo(() => ({ doc, editing }), [doc, editing]);
  const ann = useAnnotationController(backend, docPath, contentKey, articleRef);

  const refreshRecents = useCallback(() => backend.recentList().then(setRecents).catch(() => setRecents([])), [backend]);

  /** Rende attiva una scheda, ricordando dove si era arrivati nella precedente. */
  const activate = useCallback(
    (id: string) => {
      const { active } = tabs.current();
      if (active === id) return;
      if (active && readerRef.current) scrolls.current.set(active, readerRef.current.scrollTop);
      closeSearch.current();
      tabs.update((s) => ({ ...s, active: id }));
    },
    [tabs],
  );

  const addTab = useCallback(
    (tab: Tab) => {
      if (tabs.current().tabs.length >= MAX_TABS) return setError("E_TABS_LIMIT");
      tabs.update((s) => ({ ...s, tabs: [...s.tabs, tab] }));
      activate(tab.id);
    },
    [tabs, activate],
  );

  /** Mostra un documento letto dal disco: nella sua scheda se c'è già, altrimenti in una nuova. */
  const show = useCallback(
    (d: MarkdownDocument) => {
      setError(null);
      setPanel(null);
      void refreshRecents();
      const open = tabs.current().tabs.find((x) => samePath(x.doc.path, d.path));
      if (!open) return addTab(newTab(d));
      if (!open.editing) tabs.patch(open.id, { doc: d });
      activate(open.id);
    },
    [tabs, addTab, activate, refreshRecents],
  );

  const openPath = useCallback(
    (path: string) =>
      void backend.openDocument(path).then(show, (e) => {
        setError(errorText(e));
        setPanel(null);
      }),
    [backend, show],
  );

  const pick = useCallback(
    () =>
      void backend.pickDocument().then(
        (d) => d && show(d),
        (e) => setError(errorText(e)),
      ),
    [backend, show],
  );

  const createNew = () => {
    setError(null);
    setPanel(null);
    addTab(newTab(emptyDocument(), true));
  };

  const dropTabs = useCallback(
    (ids: string[]) => {
      closeSearch.current();
      ids.forEach((id) => scrolls.current.delete(id));
      tabs.update((s) => removeTabs(s, ids));
    },
    [tabs],
  );

  /** Chiude le schede, chiedendo conferma se qualcuna ha modifiche non salvate. */
  const closeTabs = (ids: string[]) => {
    if (ids.length === 0) return;
    if (!tabs.current().tabs.some((x) => x.modified && ids.includes(x.id))) return dropTabs(ids);
    setQuestion({ title: "editor.discardTitle", message: "editor.discardMessage", confirm: "editor.discard", run: () => dropTabs(ids) });
  };

  // Avvio: tema, lingua, schede lasciate aperte, documento passato come argomento, drag & drop.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    backend.getTheme().then((id) => setTheme(applyTheme(id)), () => applyTheme(DEFAULT_THEME));
    backend.getLanguage().then(setLanguage, () => undefined);
    void (async () => {
      const restore = await backend.getRestoreTabs().catch(() => true);
      setRestoreTabs(restore);
      const initial = await backend.initialDocument().catch((e) => {
        setError(errorText(e));
        return null;
      });
      if (restore) {
        const session = await backend.getSession().catch(() => ({ paths: [] as string[], active: 0 }));
        // Si tiene un posto per il file con cui è stata avviata l'applicazione.
        const paths = session.paths.filter((p) => !initial || !samePath(p, initial.path)).slice(0, initial ? MAX_TABS - 1 : MAX_TABS);
        const found: Tab[] = [];
        for (const path of paths) {
          // Un file sparito nel frattempo si salta.
          const d = await backend.openDocument(path).catch(() => null);
          if (d) found.push(newTab(d));
        }
        const wanted = session.paths[session.active];
        const selected = found.find((x) => wanted && samePath(x.doc.path, wanted)) ?? found[found.length - 1];
        tabs.update((s) => ({ tabs: [...found, ...s.tabs].slice(0, MAX_TABS), active: s.active ?? selected?.id ?? null }));
      }
      if (initial) show(initial);
      setRestored(true);
      void refreshRecents();
    })();
  }, [backend, show, tabs, refreshRecents]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    backend.onDocumentDropped((p) => openPath(p)).then((u) => (cancelled ? u() : (unlisten = u)));
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [backend, openPath]);

  // Schede aperte, per la prossima volta.
  const session = JSON.stringify({
    paths: list.flatMap((x) => (x.doc.path ? [x.doc.path] : [])),
    active: Math.max(0, list.filter((x) => x.doc.path).findIndex((x) => x.id === activeId)),
  });
  useEffect(() => {
    if (restored) backend.setSession(JSON.parse(session)).catch(() => undefined);
  }, [backend, restored, session]);

  // Il backend chiede prima di chiudere se ci sono modifiche, o se le schede andrebbero perse.
  const intercept = list.some((x) => x.modified) || (!restoreTabs && list.length > 1);
  useEffect(() => {
    if (intercepting.current === intercept) return;
    intercepting.current = intercept;
    backend.setUnsaved(intercept).catch(() => undefined);
  }, [backend, intercept]);

  useLayoutEffect(() => {
    if (readerRef.current) readerRef.current.scrollTop = scrolls.current.get(activeId ?? "") ?? 0;
  }, [activeId, editing]);

  // Indicatore di trascinamento (solo visivo: l'apertura passa dall'evento nativo).
  useEffect(() => {
    const on = (e: DragEvent) => {
      e.preventDefault();
      setDragging(e.type === "dragover" || e.type === "dragenter");
    };
    const events = ["dragenter", "dragover", "dragleave", "drop"] as const;
    events.forEach((t) => window.addEventListener(t, on));
    return () => events.forEach((t) => window.removeEventListener(t, on));
  }, []);

  const changeTheme = (id: string) => {
    setTheme(applyTheme(id));
    backend.setTheme(id).catch(() => undefined);
  };

  const changeRestoreTabs = (restore: boolean) => {
    setRestoreTabs(restore);
    backend.setRestoreTabs(restore).catch(() => undefined);
  };

  const changeLanguage = (id: string) => {
    setLanguage(id);
    backend.setLanguage(id).catch(() => undefined);
  };

  useEffect(() => {
    document.documentElement.lang = i18n.lang;
  }, [i18n.lang]);

  const selectAll = () => articleRef.current && selectContents(articleRef.current);
  const closeMenu = useCallback(() => setMenu(null), []);

  // Tasto destro: menu proprio al posto di quello del WebView (nei campi di testo resta quello nativo).
  useEffect(() => {
    const onMenu = (e: MouseEvent) => {
      if (isTextField(e.target)) return;
      e.preventDefault();
      setMenu({ x: e.clientX, y: e.clientY, canCopy: hasSelection() });
    };
    window.addEventListener("contextmenu", onMenu);
    return () => window.removeEventListener("contextmenu", onMenu);
  }, []);

  // Richiesta di chiusura della finestra (il gestore legge sempre lo stato più recente).
  const onClose = useRef<() => void>(() => undefined);
  onClose.current = () => {
    const quit = () => void backend.closeApp().catch((e) => setError(errorText(e)));
    const { tabs: open, active } = tabs.current();
    const unsaved = open.some((x) => x.modified);
    if (!restoreTabs && open.length > 1) {
      setQuestion({
        title: "tabs.quitTitle",
        message: unsaved ? "tabs.quitChoiceUnsaved" : "tabs.quitChoice",
        confirm: "tabs.quitAll",
        run: quit,
        secondary: { label: "tabs.quitTab", run: () => active && closeTabs([active]) },
      });
    } else if (unsaved) setQuestion({ title: "editor.discardTitle", message: "editor.quitMessage", confirm: "editor.quit", run: quit });
    else quit();
  };
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    backend.onCloseRequested(() => onClose.current()).then((u) => (cancelled ? u() : (unlisten = u)));
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [backend]);

  /** Apre l'editor sulla scheda attiva, dopo aver creato le copie `.bak`. */
  const startEditing = async () => {
    if (!activeTab) return;
    const { id, doc: target } = activeTab;
    try {
      await ann.store.flush();
      await backend.backupDocument(target.path);
    } catch (e) {
      setError(errorText(e));
      return;
    }
    search.close();
    ann.setDrawMode("off");
    ann.closePopover();
    ann.closePanel();
    setPanel(null);
    tabs.patch(id, { editing: true });
  };

  /** Torna alla lettura; un documento mai salvato non ha nulla da leggere e si chiude. */
  const leaveEditor = () => {
    if (!activeTab) return;
    const { id, modified, doc: target } = activeTab;
    const leave = () => (target.path ? tabs.patch(id, { editing: false, modified: false }) : dropTabs([id]));
    if (!modified) return leave();
    setQuestion({ title: "editor.discardTitle", message: "editor.discardMessage", confirm: "editor.discard", run: leave });
  };

  /** Annotazioni del documento attivo che sopravvivono al nuovo testo (`null` se non ce ne sono). */
  const prunedFor = (before: string, after: string) => {
    const { data } = ann.store.state;
    if (!ann.store.enabled || data.annotations.length + data.strokes.length === 0) return null;
    return before === after ? { data, removed: 0 } : pruneAnnotations(data, renderStatic(before), renderStatic(after));
  };

  const saveAs = async () => {
    if (!activeTab || question) return;
    const { id, doc: from } = activeTab;
    const editor = editors.current.get(id);
    const text = editor?.getMarkdown() ?? from.text;
    try {
      const path = await backend.pickSavePath(from.name || `${t("tabs.untitled")}.md`, from.path);
      if (!path) return;
      if (tabs.current().tabs.some((x) => x.id !== id && samePath(x.doc.path, path))) return setError("E_TAB_OPEN");
      await ann.store.flush();
      const pruned = from.path ? prunedFor(from.text, text) : null;
      await backend.saveDocument(path, text, null);
      // La copia porta con sé le annotazioni ancora valide; l'originale resta com'è.
      if (!samePath(path, from.path)) {
        const kept = pruned && pruned.data.annotations.length + pruned.data.strokes.length > 0 ? pruned.data : null;
        await backend.saveAnnotations(path, kept);
      } else if (pruned) ann.store.replace(pruned.data);
      const saved = await backend.openDocument(path);
      tabs.patch(id, { doc: saved, modified: false });
      editor?.markSaved();
      setError(null);
      void refreshRecents();
    } catch (e) {
      setError(errorText(e));
    }
  };

  const saveDocument = () => {
    if (!activeTab?.editing || question) return;
    const { id, doc: target } = activeTab;
    const editor = editors.current.get(id);
    if (!editor) return;
    if (!target.path) return void saveAs();
    const text = editor.getMarkdown();
    if (text === target.text) return editor.markSaved();
    const pruned = prunedFor(target.text, text);

    const write = async (expected: string | null) => {
      try {
        await backend.saveDocument(target.path, text, expected);
      } catch (e) {
        if (errorText(e) !== "E_DOC_CHANGED") return setError(errorText(e));
        setQuestion({ title: "editor.changedTitle", message: "editor.changedMessage", note: "editor.changedNote", confirm: "editor.overwrite", run: () => void write(null) });
        return;
      }
      if (pruned) ann.store.replace(pruned.data);
      tabs.patch(id, { doc: { ...target, text } });
      setError(null);
      editor.markSaved();
    };

    if (pruned?.removed)
      setQuestion({
        title: "editor.pruneTitle",
        message: "editor.pruneMessage",
        params: { n: String(pruned.removed) },
        note: "editor.pruneNote",
        confirm: "editor.pruneConfirm",
        run: () => void write(target.text),
      });
    else void write(target.text);
  };

  const print = () => backend.print().catch((e) => setError(errorText(e)));

  const hasAnnotations = ann.annotations.length + ann.strokes.length > 0;
  const startPdf = () => (hasAnnotations ? setPdfDialog(true) : void runPdf(false));
  const runPdf = async (include: boolean) => {
    setPdfDialog(false);
    if (!doc) return;
    const root = document.documentElement;
    try {
      const out = await exportDocumentPdf(backend, doc.path, {
        prepare: async () => {
          root.dataset.printAnnotations = include ? "on" : "off";
          if (!include) clearAnnotationHighlights();
          await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        },
        restore: () => {
          delete root.dataset.printAnnotations;
          ann.repaint();
        },
      });
      if (out.status === "saved") setNotice({ key: "pdf.saved", params: { path: out.path } });
      else if (out.status === "unsupported") {
        setNotice({ key: "pdf.unsupported" });
        await print();
      }
    } catch (e) {
      setError(errorText(e));
    }
  };

  // Scorciatoie: Ctrl/Cmd+F cerca, +O apri, +P stampa.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === "f") {
        e.preventDefault();
        if (doc && !editing) search.show();
      } else if (mod && k === "s") {
        e.preventDefault();
        if (e.shiftKey) void saveAs();
        else saveDocument();
      } else if (mod && k === "n") {
        e.preventDefault();
        if (!question) createNew();
      } else if (mod && k === "w") {
        e.preventDefault();
        if (activeId && !question) closeTabs([activeId]);
      } else if (e.ctrlKey && e.key === "Tab" && list.length > 1) {
        e.preventDefault();
        const i = list.findIndex((x) => x.id === activeId);
        activate(list[(i + (e.shiftKey ? list.length - 1 : 1)) % list.length]!.id);
      } else if (mod && k === "o") {
        e.preventDefault();
        pick();
      } else if (mod && k === "p") {
        e.preventDefault();
        if (doc && !editing) void print();
      } else if (mod && k === "a" && !isTextField(e.target)) {
        // Solo il documento, non barra e pannelli. Ctrl+C resta quello nativo.
        e.preventDefault();
        if (!document.querySelector(".dialog-backdrop")) selectAll();
      } else if (mod && k === "z" && ann.drawMode !== "off") {
        e.preventDefault();
        ann.store.removeLastStroke();
      } else if (e.key === "Escape" && !editing) {
        if (menu) closeMenu();
        else if (ann.popover) ann.closePopover();
        else if (ann.drawMode !== "off") ann.setDrawMode("off");
        else if (search.open) search.close();
        else setPanel(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onLink = useCallback(
    (href: string) => {
      if (!doc) return;
      const action = classifyLink(href, doc.path);
      if (action.type === "anchor") document.getElementById(action.id)?.scrollIntoView?.({ block: "start" });
      else if (action.type === "external") backend.openExternal(action.url).catch((e) => setError(errorText(e)));
      else if (action.type === "document") openPath(action.path);
      else setError("E_LINK_UNSUPPORTED");
    },
    [backend, doc, openPath],
  );

  const renderContext = useMemo<RenderContext>(
    () => ({ renderMedia: (media) => <MediaBlock media={media} />, onLink }),
    [onLink],
  );
  const resolver = useMemo<MediaResolver>(
    () => ({ resolve: (src) => backend.mediaUrl(doc?.path ?? "", src) }),
    [backend, doc?.path],
  );

  const removeRecent = (path: string) => backend.recentRemove(path).then(refreshRecents, (e) => setError(errorText(e)));
  const clearRecents = async () => {
    setConfirmClear(false);
    await backend.recentClear().catch((e) => setError(errorText(e)));
    void refreshRecents();
  };

  return (
    <I18nContext.Provider value={i18n}>
    <div className="app">
      <header className="toolbar">
        <button type="button" className="btn-primary" onClick={() => pick()} title={t("open.title")} aria-label={t("open")}>
          <IconOpen />
          <span className="label">{t("open")}</span>
        </button>
        <button type="button" className="btn-icon" onClick={createNew} disabled={list.length >= MAX_TABS} aria-label={t("new")} title={t("new.title")}>
          <IconNew />
        </button>
        <div className="menu-wrap">
          <button
            type="button"
            className="btn-icon"
            aria-haspopup="menu"
            aria-expanded={panel === "recent"}
            aria-label={t("recent")}
            title={t("recent.title")}
            onClick={() => {
              if (panel !== "recent") void refreshRecents();
              setPanel(panel === "recent" ? null : "recent");
            }}
          >
            <IconClock />
          </button>
          {panel === "recent" && (
            <RecentMenu entries={recents} onOpen={(p) => openPath(p)} onRemove={(p) => void removeRecent(p)} onClear={() => setConfirmClear(true)} />
          )}
        </div>
        <span className="title" />
        <button
          type="button"
          className={`btn-icon ${editing ? "on" : ""}`}
          onClick={() => (editing ? leaveEditor() : void startEditing())}
          disabled={!doc}
          aria-pressed={editing}
          aria-label={t("edit")}
          title={t(editing ? "edit.exit" : "edit.title")}
        >
          <IconEdit />
        </button>
        <button
          type="button"
          className="btn-icon"
          onClick={saveDocument}
          // Un documento mai salvato si può sempre salvare: chiede nome e cartella.
          disabled={!activeTab || (!activeTab.modified && !!activeTab.doc.path)}
          aria-label={t("editor.save")}
          title={t("editor.saveTitle")}
        >
          <IconSave />
        </button>
        <button type="button" className="btn-icon" onClick={() => void saveAs()} disabled={!doc} aria-label={t("saveAs")} title={t("saveAs.title")}>
          <IconSaveAs />
        </button>
        <ThemePicker value={theme} onChange={changeTheme} />
        <button type="button" className={`btn-icon ${ann.drawMode !== "off" ? "on" : ""}`} onClick={ann.toggleDraw} disabled={!doc || editing || !ann.store.enabled} aria-pressed={ann.drawMode !== "off"} aria-label={t("draw")} title={t("draw.title")}>
          <IconPen />
        </button>
        <button type="button" className={`btn-icon ${ann.panelOpen ? "on" : ""}`} onClick={ann.togglePanel} disabled={!doc || editing} aria-pressed={ann.panelOpen} aria-label={t("annotations")} title={t("annotations.title")}>
          <IconNotes />
        </button>
        <button type="button" className="btn-icon" onClick={search.show} disabled={!doc || editing} aria-label={t("search")} title={t("search.title")}>
          <IconSearch />
        </button>
        <button type="button" className="btn-icon" onClick={startPdf} disabled={!doc || editing} aria-label={t("pdf.button")} title={t("pdf.title")}>
          <IconPdf />
        </button>
        <button type="button" className="btn-icon" onClick={() => void print()} disabled={!doc || editing} aria-label={t("print")} title={t("print.title")}>
          <IconPrint />
        </button>
        <button type="button" className="btn-icon" onClick={() => void backend.openHelp(i18n.lang).catch((e) => setError(errorText(e)))} aria-label={t("help")} title={t("help")}>
          <IconInfo />
        </button>
        <button type="button" className="btn-icon" onClick={() => setPanel("settings")} aria-label={t("settings")} title={t("settings")}>
          <IconSettings />
        </button>
      </header>

      <TabBar tabs={list} active={activeId} onSelect={activate} onClose={closeTabs} onNew={createNew} />

      {search.open && (
        <SearchBar
          query={search.query}
          count={search.count}
          active={search.active}
          truncated={search.truncated}
          onQuery={search.setQuery}
          onNext={search.next}
          onPrev={search.prev}
          onClose={search.close}
        />
      )}

      {error && (
        <div className="banner" role="alert">
          <span>{i18n.error(error)}</span>
          <button type="button" onClick={() => setError(null)}>
            {t("close")}
          </button>
        </div>
      )}

      {notice && (
        <div className="banner info" role="status">
          <span>{t(notice.key, notice.params)}</span>
          <button type="button" onClick={() => setNotice(null)}>
            {t("close")}
          </button>
        </div>
      )}

      <div className="workspace">
      {list
        .filter((x) => x.editing)
        .map((tab) => (
          <MarkdownEditor
            key={tab.id}
            ref={(handle) => {
              if (handle) editors.current.set(tab.id, handle);
              else editors.current.delete(tab.id);
            }}
            active={tab.id === activeId}
            source={tab.doc.text}
            resolveImage={(src) => backend.mediaUrl(tabs.current().tabs.find((x) => x.id === tab.id)?.doc.path ?? "", src)}
            onDirty={(modified) => tabs.patch(tab.id, { modified })}
          />
        ))}
      {!editing && (
      <main className={`reader ${ann.drawMode !== "off" ? "drawing" : ""}`} ref={readerRef} tabIndex={0} aria-label={t("document")} onClick={ann.onReaderClick}>
        {doc ? (
          <div className="page">
            <div className="doc-surface" ref={surfaceRef} key={activeId}>
              <MediaProvider value={resolver}>
                <MarkdownView ref={articleRef} source={doc.text} context={renderContext} />
              </MediaProvider>
              <InkLayer
                surfaceRef={surfaceRef}
                articleRef={articleRef}
                strokes={ann.strokes}
                mode={ann.drawMode}
                color={ann.inkColor}
                width={ann.inkWidth}
                contentKey={doc}
                onAdd={ann.store.addStroke}
                onErase={ann.store.removeStroke}
              />
              <PrintNotes annotations={ann.annotations} />
            </div>
          </div>
        ) : (
          <div className="empty-state">
            <div className="logo" aria-hidden="true">
              M<span>↓</span>
            </div>
            <h1>Markdown Reader</h1>
            <p>{t("empty.tagline")}</p>
            <button type="button" className="btn-primary big" onClick={() => pick()}>
              <IconOpen />
              <span className="label">{t("empty.open")}</span>
            </button>
            <p className="hint">{t("empty.hint")}</p>
          </div>
        )}
      </main>
      )}
      {ann.panelOpen && doc && (
        <AnnotationPanel
          annotations={ann.annotations}
          strokes={ann.strokes}
          resolved={ann.resolved}
          disabledReason={ann.store.state.error ? t("panel.disabled", { reason: i18n.error(ann.store.state.error) }) : null}
          saveError={ann.store.state.saveError && i18n.error(ann.store.state.saveError)}
          onGo={ann.go}
          onNote={(id, note) => ann.store.update(id, { note })}
          onDelete={ann.store.remove}
          onClearStrokes={ann.store.clearStrokes}
          onClearAll={() => setConfirmAnnClear(true)}
          onClose={ann.closePanel}
        />
      )}
      </div>

      <SelectionBubble articleRef={articleRef} enabled={!!doc && ann.store.enabled && ann.drawMode === "off"} onCreate={ann.createFromSelection} />
      {ann.popover && ann.popoverAnnotation && (
        <NotePopover
          key={ann.popoverAnnotation.id}
          annotation={ann.popoverAnnotation}
          point={ann.popover}
          onChange={(patch) => ann.store.update(ann.popoverAnnotation!.id, patch)}
          onDelete={() => {
            ann.store.remove(ann.popoverAnnotation!.id);
            ann.closePopover();
          }}
          onClose={ann.closePopover}
        />
      )}
      {ann.drawMode !== "off" && (
        <DrawPalette
          mode={ann.drawMode}
          color={ann.inkColor}
          width={ann.inkWidth}
          canUndo={ann.strokes.length > 0}
          onMode={ann.setDrawMode}
          onColor={ann.setInkColor}
          onWidth={ann.setInkWidth}
          onUndo={ann.store.removeLastStroke}
          onClose={() => ann.setDrawMode("off")}
        />
      )}
      {pdfDialog && <PdfDialog hasAnnotations={hasAnnotations} onExport={(inc) => void runPdf(inc)} onCancel={() => setPdfDialog(false)} />}
      {confirmAnnClear && (
        <ConfirmDialog
          title={t("ann.clearTitle")}
          message={t("ann.clearMessage")}
          note={t("ann.clearNote")}
          confirmLabel={t("delete")}
          onConfirm={() => {
            ann.store.clearAll();
            setConfirmAnnClear(false);
          }}
          onCancel={() => setConfirmAnnClear(false)}
        />
      )}

      {question && (
        <ConfirmDialog
          title={t(question.title)}
          message={t(question.message, question.params)}
          note={question.note && t(question.note)}
          confirmLabel={t(question.confirm)}
          onConfirm={() => {
            setQuestion(null);
            question.run();
          }}
          secondaryLabel={question.secondary && t(question.secondary.label)}
          onSecondary={() => {
            setQuestion(null);
            question.secondary?.run();
          }}
          onCancel={() => setQuestion(null)}
        />
      )}

      {dragging && <div className="drop-overlay">{t("drop")}</div>}
      {panel === "settings" && <SettingsDialog language={language} onLanguage={changeLanguage} restoreTabs={restoreTabs} onRestoreTabs={changeRestoreTabs} onClose={() => setPanel(null)} />}
      {confirmClear && (
        <ConfirmDialog
          title={t("recent.clearTitle")}
          message={t("recent.clearMessage")}
          note={t("recent.clearNote")}
          confirmLabel={t("recent.clearConfirm")}
          onConfirm={() => void clearRecents()}
          onCancel={() => setConfirmClear(false)}
        />
      )}
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} canSelectAll={!!doc && !editing} canCopy={menu.canCopy} onSelectAll={selectAll} onCopy={copySelection} onClose={closeMenu} />
      )}
    </div>
    </I18nContext.Provider>
  );
}
