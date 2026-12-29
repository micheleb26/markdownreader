import { describe, expect, it } from "vitest";
import { classifyLink, resolveSiblingPath } from "../src/modules/documents/links";

describe("collegamenti", () => {
  it("risolve i percorsi relativi al documento (Windows e POSIX)", () => {
    expect(resolveSiblingPath("C:\\docs\\guide\\a.md", "b.md")).toBe("C:\\docs\\guide\\b.md");
    expect(resolveSiblingPath("C:\\docs\\guide\\a.md", "../x/c.md")).toBe("C:\\docs\\x\\c.md");
    expect(resolveSiblingPath("/home/u/docs/a.md", "./sub/b.md")).toBe("/home/u/docs/sub/b.md");
  });

  it("classifica le azioni", () => {
    const doc = "/d/a.md";
    expect(classifyLink("#sezione-uno", doc)).toEqual({ type: "anchor", id: "sezione-uno" });
    expect(classifyLink("#caff%C3%A8", doc)).toEqual({ type: "anchor", id: "caffè" });
    expect(classifyLink("https://example.com/x", doc)).toEqual({ type: "external", url: "https://example.com/x" });
    expect(classifyLink("mailto:a@b.c", doc)).toEqual({ type: "external", url: "mailto:a@b.c" });
    expect(classifyLink("altro.md#x", doc)).toEqual({ type: "document", path: "/d/altro.md" });
    expect(classifyLink("My%20Doc.md", doc)).toEqual({ type: "document", path: "/d/My Doc.md" });
  });

  it("ignora gli schemi pericolosi e i file non Markdown", () => {
    for (const h of ["javascript:alert(1)", "file:///etc/passwd", "ms-msdt:x", "data:text/html,x", "tool.exe", "#", "vbscript:x"]) {
      expect(classifyLink(h, "/d/a.md").type, h).toBe("ignore");
    }
  });
});
