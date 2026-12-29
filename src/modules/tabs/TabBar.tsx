import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { IconFile, IconFileModified } from "../ui/icons";
import { MAX_TABS, type Tab } from "./tabs";

interface Props {
  tabs: Tab[];
  active: string | null;
  onSelect(id: string): void;
  onClose(ids: string[]): void;
  onNew(): void;
}

export function TabBar({ tabs, active, onSelect, onClose, onNew }: Props) {
  const { t } = useI18n();
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const outside = (e: Event) => !(e.target as Element).closest?.(".tab-menu") && close();
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("mousedown", outside);
    window.addEventListener("keydown", key);
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("mousedown", outside);
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [menu]);

  if (tabs.length === 0) return null;
  const at = menu ? tabs.findIndex((x) => x.id === menu.id) : -1;
  const ids = (list: Tab[]) => list.map((x) => x.id);
  const items = [
    { label: t("tabs.close"), ids: at >= 0 ? [tabs[at]!.id] : [] },
    { label: t("tabs.closeLeft"), ids: ids(tabs.slice(0, Math.max(0, at))) },
    { label: t("tabs.closeRight"), ids: at >= 0 ? ids(tabs.slice(at + 1)) : [] },
    { label: t("tabs.closeAll"), ids: ids(tabs) },
  ];

  return (
    <div className="tabbar">
      <div className="tabs" role="tablist" aria-label={t("tabs.label")}>
        {tabs.map((tab) => {
          const name = tab.doc.name || t("tabs.untitled");
          return (
            <div
              key={tab.id}
              className={`tab ${tab.id === active ? "on" : ""}`}
              // Clic centrale: chiude, come nei browser.
              onMouseDown={(e) => e.button === 1 && e.preventDefault()}
              onAuxClick={(e) => e.button === 1 && onClose([tab.id])}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setMenu({ x: Math.min(e.clientX, window.innerWidth - 240), y: e.clientY, id: tab.id });
              }}
            >
              <button type="button" role="tab" aria-selected={tab.id === active} title={tab.doc.path || name} onClick={() => onSelect(tab.id)}>
                {tab.modified ? (
                  <span className="doc-modified" role="img" aria-label={t("editor.modified")} title={t("editor.modified")}>
                    <IconFileModified />
                  </span>
                ) : (
                  <IconFile />
                )}
                <span className="name">{name}</span>
              </button>
              <button type="button" className="tab-close" aria-label={t("tabs.closeNamed", { name })} title={t("tabs.close")} onClick={() => onClose([tab.id])}>
                ×
              </button>
            </div>
          );
        })}
      </div>
      <button type="button" className="tab-new" aria-label={t("new")} title={t("new.title")} disabled={tabs.length >= MAX_TABS} onClick={onNew}>
        +
      </button>
      {menu && at >= 0 && (
        <div className="context-menu tab-menu" role="menu" style={{ left: menu.x, top: menu.y }}>
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.ids.length === 0}
              onClick={() => {
                setMenu(null);
                onClose(item.ids);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
