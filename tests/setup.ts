import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// I test verificano i testi italiani: si simula un sistema in italiano.
Object.defineProperty(navigator, "language", { value: "it-IT", configurable: true });

afterEach(() => cleanup());

// jsdom non calcola il layout: ProseMirror chiede le misure per scorrere fino al cursore.
const noRects = () => [] as unknown as DOMRectList;
for (const proto of [Text.prototype, Range.prototype] as unknown as { getClientRects?: () => DOMRectList; getBoundingClientRect?: () => DOMRect }[]) {
  proto.getClientRects ??= noRects;
  proto.getBoundingClientRect ??= () => new DOMRect();
}
