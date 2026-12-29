import { describe, expect, it } from "vitest";
import { media, renderMarkdown, links } from "./helpers";
import { fireEvent } from "@testing-library/react";

const html = (src: string) => renderMarkdown(src).root.innerHTML;

describe("sicurezza del rendering", () => {
  it("elimina script e gestori di eventi", () => {
    const out = html('<script>window.hacked=1</script><img src="x.png" onerror="window.hacked=1"><p onclick="x()" onmouseover="y()">t</p>');
    expect(out).not.toMatch(/<script/i);
    expect(out).not.toMatch(/onerror|onclick|onmouseover/i);
    expect((window as unknown as { hacked?: number }).hacked).toBeUndefined();
  });

  it("elimina iframe, object, embed, form e meta", () => {
    const out = html('<iframe src="https://evil.test"></iframe><object data="x"></object><embed src="x"><form action="https://evil.test"><input name="a"></form><meta http-equiv="refresh" content="0;url=https://evil.test"><base href="https://evil.test/">');
    expect(out).not.toMatch(/<(iframe|object|embed|form|meta|base)\b/i);
  });

  it("elimina l'attributo style e link/stili esterni", () => {
    const out = html('<p style="background:url(https://evil.test/x)">x</p><link rel="stylesheet" href="https://evil.test/a.css"><style>@import url(https://evil.test)</style>');
    expect(out).not.toMatch(/style=|<style|<link/i);
  });

  it("neutralizza gli URL con schemi non autorizzati", () => {
    const { root } = renderMarkdown('[a](javascript:alert(1)) [b](data:text/html,<script>1</script>) [c](vbscript:x) <a href="javascript:alert(1)">d</a> [ok](https://example.com)');
    const hrefs = [...root.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs.filter((h) => h && /^(javascript|data|vbscript):/i.test(h))).toEqual([]);
    expect(hrefs).toContain("https://example.com");
  });

  it("non inoltra al modulo multimediale URL con schemi pericolosi", () => {
    renderMarkdown('![x](javascript:alert(1)) <img src="data:image/svg+xml,<svg onload=alert(1)>"> <video src="javascript:x"></video>');
    expect(media.filter((m) => /^(javascript|data):/i.test(m.src))).toEqual([]);
  });

  it("i collegamenti non navigano: delegano all'host", () => {
    const { root } = renderMarkdown("[sito](https://example.com)");
    const a = root.querySelector("a")!;
    const notPrevented = fireEvent.click(a);
    expect(notPrevented).toBe(false); // preventDefault chiamato
    expect(links).toEqual(["https://example.com"]);
  });

  it("i blocchi di codice non vengono mai interpretati", () => {
    const { root } = renderMarkdown("```html\n<script>window.hacked=1</script>\n```");
    expect(root.querySelector("script")).toBeNull();
    expect(root.querySelector("code")?.textContent).toContain("<script>");
  });
});
