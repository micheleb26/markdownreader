import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LANGUAGES } from "../src/modules/i18n";

const DIR = "packaging/portableapps";
const read = (f: string) => readFileSync(`${DIR}/${f}`, "utf8");
const rust = readFileSync("src-tauri/src/commands.rs", "utf8");
const all = (html: string, re: RegExp) => [...html.matchAll(re)].map((m) => m[1]!);

describe("guida utente", () => {
  const index = read("help.html");
  const english = read("help_en-US.html");
  const files = LANGUAGES.map((l) => ({ id: l.id, file: new RegExp(`"(help_${l.id}-[A-Z]{2}\\.html)"`).exec(rust)?.[1] }));

  it.each(files)("$id: file presente, collegato dall'indice e completo", ({ id, file }) => {
    expect(file, `help_file() in commands.rs non prevede ${id}`).toBeDefined();
    const html = read(file!);
    expect(html).toContain(`<html lang="${file!.slice(5, -5)}">`);
    expect(index).toContain(`href="${file}"`);
    expect(all(html, /<section id="(\w+)"/g)).toEqual(all(english, /<section id="(\w+)"/g));
    const images = all(html, /src="([^"]+)"/g);
    expect(images).toEqual(all(english, /src="([^"]+)"/g));
    for (const i of images) expect(existsSync(`${DIR}/${i}`), i).toBe(true);
  });
});
