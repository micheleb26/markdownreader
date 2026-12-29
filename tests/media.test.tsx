import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { classifyMedia, isRemoteSrc } from "../src/modules/media/classify";
import { MediaBlock } from "../src/modules/media/MediaBlock";
import { MediaProvider } from "../src/modules/media/MediaContext";
import { describeMediaError, nativeVideoEngine } from "../src/modules/media/video/nativeVideoEngine";
import { getVideoEngine, setVideoEngine } from "../src/modules/media/video/registry";
import type { VideoEngine } from "../src/modules/media/video/engine";

const resolver = { resolve: (s: string) => `app://media/?src=${encodeURIComponent(s)}` };
const show = (src: string, extra = {}) =>
  render(
    <MediaProvider value={resolver}>
      <MediaBlock media={{ src, alt: "alt", ...extra }} />
    </MediaProvider>,
  );

afterEach(() => setVideoEngine(nativeVideoEngine));

describe("classificazione", () => {
  it.each([
    ["a.png", "image"], ["a.JPG", "image"], ["a.gif", "image"], ["a.webp", "image"], ["a.avif", "image"], ["a.bmp", "image"],
    ["https://x.test/a.gif?v=2", "image"], ["clip.mp4", "video"], ["x.MKV", "video"], ["x.avi#t=3", "video"], ["x.webm", "video"],
    ["logo.svg", "unsupported"], ["https://x.test/b.svg?x=1", "unsupported"], ["senza-estensione", "image"],
  ])("%s -> %s", (src, kind) => {
    expect(classifyMedia({ src, alt: "" })).toBe(kind);
  });

  it("riconosce le risorse remote", () => {
    expect(isRemoteSrc("https://a.b/c.png")).toBe(true);
    expect(isRemoteSrc("HTTP://a.b/c.png")).toBe(true);
    expect(isRemoteSrc("img/c.png")).toBe(false);
  });
});

describe("immagini e GIF", () => {
  it("passano dal resolver del backend: mai l'URL originale", () => {
    const { container } = show("https://example.com/a.gif");
    const img = container.querySelector("img")!;
    expect(img.src.startsWith("app://media/")).toBe(true);
    expect(img.src.startsWith("https://")).toBe(false);
    expect(img.getAttribute("loading")).toBe("lazy");
  });

  it("mostrano un segnaposto in caso di errore di caricamento", () => {
    const { container } = show("rotta.png");
    fireEvent.error(container.querySelector("img")!);
    expect(screen.getByRole("img").textContent).toContain("Immagine non disponibile");
    expect(container.querySelector("img")).toBeNull();
  });

  it("l'SVG non viene visualizzato", () => {
    const { container } = show("logo.svg");
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("SVG");
  });
});

describe("video", () => {
  it("un video locale monta subito il player nativo con controlli", () => {
    const { container } = show("clip.mp4");
    const v = container.querySelector("video")!;
    expect(v.controls).toBe(true);
    expect(v.autoplay).toBe(false);
    expect(v.src.startsWith("app://media/")).toBe(true);
  });

  it("un video remoto NON parte né scarica nulla finché l'utente non lo chiede", () => {
    const { container } = show("https://example.com/v.mp4");
    expect(container.querySelector("video")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /riproduci/i }));
    expect(container.querySelector("video")).not.toBeNull();
  });

  it("segnala codec non supportato senza bloccare l'app", () => {
    const { container } = show("clip.mkv");
    const v = container.querySelector("video")!;
    Object.defineProperty(v, "error", { value: { code: 4 } });
    fireEvent.error(v);
    expect(screen.getByRole("alert").textContent).toMatch(/codec/i);
    expect(container.querySelector("video")).toBeNull();
  });

  it("messaggi distinti per rete e decodifica", () => {
    expect(describeMediaError(2)).toBe("E_MEDIA_NETWORK");
    expect(describeMediaError(3)).toBe("E_MEDIA_DECODE");
    expect(describeMediaError(4)).toBe("E_MEDIA_UNSUPPORTED");
  });

  it("il motore video è sostituibile senza toccare il resto", () => {
    const fake: VideoEngine = {
      id: "fake",
      Player: ({ src, title }) => <div data-testid="fake-player" data-src={src}>{title}</div>,
    };
    setVideoEngine(fake);
    expect(getVideoEngine().id).toBe("fake");
    show("clip.mp4");
    expect(screen.getByTestId("fake-player").getAttribute("data-src")).toContain("clip.mp4");
    expect(document.querySelector("video")).toBeNull();
  });

  it("in stampa resta un riferimento statico al video", () => {
    const { container } = show("https://example.com/v.mp4");
    expect(container.querySelector(".video-print-fallback")?.textContent).toContain("https://example.com/v.mp4");
  });
});
