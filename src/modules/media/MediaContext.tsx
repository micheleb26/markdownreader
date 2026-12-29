import { createContext, useContext } from "react";

/** Trasforma un riferimento del documento nell'URL con cui il webview chiede la risorsa. */
export interface MediaResolver {
  resolve(src: string): string;
}

const MediaContext = createContext<MediaResolver | null>(null);
export const MediaProvider = MediaContext.Provider;

export function useMediaResolver(): MediaResolver {
  const r = useContext(MediaContext);
  if (!r) throw new Error("MediaProvider mancante");
  return r;
}
