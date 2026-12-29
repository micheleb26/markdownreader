import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function files(dir: string, ext: RegExp): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p, ext) : ext.test(p) ? [p] : [];
  });
}
const src = (dir: string) => files(dir, /\.(ts|tsx)$/).map((f) => ({ f, t: readFileSync(f, "utf8") }));

describe("separazione dei moduli", () => {
  it("solo modules/backend/tauriBackend importa @tauri-apps", () => {
    const offenders = src("src").filter(({ f, t }) => /@tauri-apps/.test(t) && !f.replaceAll("\\", "/").endsWith("backend/tauriBackend.ts"));
    expect(offenders.map((o) => o.f)).toEqual([]);
  });

  it("il renderer Markdown non dipende da Tauri, backend, media o ricerca", () => {
    for (const { f, t } of src("src/modules/markdown")) {
      expect(t, f).not.toMatch(/@tauri-apps|\/backend\/|\.\.\/media\/|\.\.\/search\//);
    }
  });

  it("il modulo multimediale non dipende dal motore Markdown (se non per il tipo MediaRef) né da Tauri", () => {
    for (const { f, t } of src("src/modules/media")) {
      expect(t, f).not.toMatch(/@tauri-apps|react-markdown|remark|rehype|\/backend\//);
      for (const m of t.matchAll(/from "(\.\.\/markdown\/[^"]+)"/g)) expect(m[1], f).toBe("../markdown/engine");
    }
  });

  it("il motore video non conosce Markdown, Tauri né il backend", () => {
    for (const { f, t } of src("src/modules/media/video")) {
      expect(t, f).not.toMatch(/from "[^"]*(markdown|backend)[^"]*"|@tauri-apps/i);
    }
  });

  it("il backend Rust non contiene motori o logica Markdown", () => {
    const cargo = readFileSync("src-tauri/Cargo.toml", "utf8");
    expect(cargo).not.toMatch(/pulldown|comrak|markdown-rs|markdown =|mdast|cmark|maud/i);
    for (const f of files("src-tauri/src", /\.rs$/)) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/pulldown_cmark|comrak|cmark|markdown::/);
    }
  });

  it("nessuna libreria usa Internet direttamente dal frontend", () => {
    for (const { f, t } of src("src")) {
      expect(t, f).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|navigator\.sendBeacon/);
    }
  });
});

describe("privacy e permessi", () => {
  it("la CSP del webview impedisce qualunque caricamento diretto da Internet", () => {
    const conf = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
    const csp: string = conf.app.security.csp;
    expect(csp).toMatch(/default-src 'none'/);
    expect(csp).not.toMatch(/https?:\/\/(?!mdrmedia\.localhost|ipc\.localhost)/);
    expect(csp).not.toMatch(/'unsafe-eval'|script-src[^;]*'unsafe-inline'/);
    expect(csp).toMatch(/frame-src 'none'/);
    expect(csp).toMatch(/object-src 'none'/);
  });

  it("le capability Tauri elencano solo permessi specifici (nessun permesso generico)", () => {
    const cap = JSON.parse(readFileSync("src-tauri/capabilities/default.json", "utf8"));
    for (const p of cap.permissions as string[]) {
      expect(p, p).not.toMatch(/:default$|fs:|shell:|http:|opener:|\*/);
    }
    // ogni comando dichiarato in build.rs ha il proprio permesso
    const build = readFileSync("src-tauri/build.rs", "utf8");
    const cmds = [...build.matchAll(/^\s+"([a-z_]+)",$/gm)].map((m) => m[1]!);
    expect(cmds.length).toBeGreaterThan(5);
    for (const c of cmds) expect(cap.permissions).toContain(`allow-${c.replaceAll("_", "-")}`);
  });

  it("nessuna telemetria/analytics/tracciamento tra le dipendenze", () => {
    const pkg = readFileSync("package.json", "utf8") + readFileSync("src-tauri/Cargo.toml", "utf8");
    expect(pkg).not.toMatch(/sentry|analytics|telemetry|mixpanel|segment|posthog|amplitude|updater/i);
  });
});
