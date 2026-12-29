import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Backend } from "../src/core/types";
import { useAnnotationStore } from "../src/modules/annotations/store";

const ann = { kind: "highlight" as const, color: "yellow" as const, start: 0, end: 4, selector: { exact: "Alfa", prefix: "", suffix: "" } };

function backendWith(load: () => Promise<unknown>) {
  return { loadAnnotations: vi.fn(load), saveAnnotations: vi.fn(async () => undefined) } as unknown as Backend & {
    loadAnnotations: ReturnType<typeof vi.fn>;
    saveAnnotations: ReturnType<typeof vi.fn>;
  };
}
const flush = () => act(async () => void (await vi.advanceTimersByTimeAsync(10)));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("store delle annotazioni", () => {
  it("carica, aggiunge e salva con ritardo nel file laterale", async () => {
    const b = backendWith(async () => null);
    const { result } = renderHook(() => useAnnotationStore(b, "/d/pippo.md"));
    await flush();
    expect(result.current.enabled).toBe(true);
    act(() => void result.current.add(ann));
    expect(b.saveAnnotations).not.toHaveBeenCalled(); // debounce
    await act(async () => void (await vi.advanceTimersByTimeAsync(700)));
    expect(b.saveAnnotations).toHaveBeenCalledTimes(1);
    const [path, data] = b.saveAnnotations.mock.calls[0]!;
    expect(path).toBe("/d/pippo.md");
    expect(data.version).toBe(1);
    expect(data.annotations[0]).toMatchObject({ kind: "highlight", color: "yellow", start: 0, end: 4 });
    expect(data.annotations[0].id).toBeTruthy();
  });

  it("aggiorna l'appunto e il colore, rimuove la nota vuota", async () => {
    const b = backendWith(async () => null);
    const { result } = renderHook(() => useAnnotationStore(b, "/d/a.md"));
    await flush();
    let id = "";
    act(() => void (id = result.current.add(ann)));
    act(() => result.current.update(id, { note: "ricorda", color: "blue" }));
    expect(result.current.state.data.annotations[0]).toMatchObject({ note: "ricorda", color: "blue" });
    act(() => result.current.update(id, { note: "" }));
    expect("note" in result.current.state.data.annotations[0]!).toBe(false);
  });

  it("eliminare l'ultima annotazione cancella il file laterale (null)", async () => {
    const b = backendWith(async () => null);
    const { result } = renderHook(() => useAnnotationStore(b, "/d/a.md"));
    await flush();
    let id = "";
    act(() => void (id = result.current.add(ann)));
    act(() => result.current.remove(id));
    await act(async () => void (await vi.advanceTimersByTimeAsync(700)));
    expect(b.saveAnnotations).toHaveBeenLastCalledWith("/d/a.md", null);
  });

  it("ripristina i dati esistenti e salva subito quanto in sospeso cambiando documento", async () => {
    const stored = { version: 1, annotations: [{ id: "k", ...ann, created: "", updated: "" }], strokes: [] };
    const b = backendWith(async () => stored);
    const { result, rerender } = renderHook(({ p }) => useAnnotationStore(b, p), { initialProps: { p: "/d/a.md" } });
    await flush();
    expect(result.current.state.data.annotations).toHaveLength(1);
    act(() => void result.current.add({ ...ann, start: 5, end: 9 }));
    rerender({ p: "/d/b.md" }); // cambio documento prima dello scadere del ritardo
    await flush();
    expect(b.saveAnnotations).toHaveBeenCalledTimes(1);
    expect(b.saveAnnotations.mock.calls[0]![0]).toBe("/d/a.md");
    expect(b.saveAnnotations.mock.calls[0]![1].annotations).toHaveLength(2);
  });

  it("un file danneggiato disattiva le annotazioni e non viene mai riscritto", async () => {
    const b = backendWith(async () => {
      throw "Il file delle annotazioni è danneggiato (JSON non valido). Non verrà sovrascritto.";
    });
    const { result } = renderHook(() => useAnnotationStore(b, "/d/a.md"));
    await flush();
    expect(result.current.enabled).toBe(false);
    expect(result.current.state.error).toMatch(/danneggiato/);
    act(() => void result.current.add(ann));
    await act(async () => void (await vi.advanceTimersByTimeAsync(2000)));
    expect(b.saveAnnotations).not.toHaveBeenCalled();
  });

  it("segnala gli errori di scrittura (cartella in sola lettura)", async () => {
    const b = backendWith(async () => null);
    b.saveAnnotations.mockRejectedValue("Impossibile salvare le annotazioni: la cartella del documento è in sola lettura.");
    const { result } = renderHook(() => useAnnotationStore(b, "/d/a.md"));
    await flush();
    act(() => void result.current.add(ann));
    await act(async () => void (await vi.advanceTimersByTimeAsync(700)));
    expect(result.current.state.saveError).toMatch(/sola lettura/);
  });

  it("gestisce i tratti a mano libera", async () => {
    const b = backendWith(async () => null);
    const { result } = renderHook(() => useAnnotationStore(b, "/d/a.md"));
    await flush();
    const stroke = { tool: "pen" as const, color: "red" as const, width: 4, block: 0, fingerprint: "p:x", points: [[0.1, 1]] as [number, number][] };
    act(() => result.current.addStroke(stroke));
    act(() => result.current.addStroke({ ...stroke, color: "blue" }));
    expect(result.current.state.data.strokes).toHaveLength(2);
    act(() => result.current.removeLastStroke());
    expect(result.current.state.data.strokes.map((s) => s.color)).toEqual(["red"]);
    act(() => result.current.removeStroke(result.current.state.data.strokes[0]!.id));
    expect(result.current.state.data.strokes).toHaveLength(0);
  });
});
