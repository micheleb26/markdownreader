/** Icone della barra dell'editor, in stile Quill (tratto semplice, griglia 18×18). Disegnate per l'app. */
const PATHS = {
  bold: "M5 3h5a3 3 0 0 1 0 6H5zM5 9h6a3 3 0 0 1 0 6H5z",
  italic: "M8 3h5M5 15h5M10.5 3l-3 12",
  strike: "M3 9h12M12.5 5.5C12 4 10.7 3 9 3S5.5 4 5.5 5.7M12.6 11.5c.6 2-1 3.5-3.6 3.5-1.9 0-3.3-1-3.7-2.5",
  code: "M6 5L2 9l4 4M12 5l4 4-4 4",
  ordered: "M8 4h8M8 9h8M8 14h8M2.5 3l1.2-.7V6M2 8.5c.3-1 2.4-1 2.4.2 0 .8-2.4 2-2.4 2.3h2.5M2 12.5h2.3L3.1 14c1.9 0 1.7 2.2-.9 1.8",
  bullet: "M7 4h9M7 9h9M7 14h9M3 4h.01M3 9h.01M3 14h.01",
  task: "M9 5h7M9 13h7M2 5l1.5 1.5L6.5 3.5M2.5 11h4v4h-4z",
  link: "M7.5 10.5l3-3M8 5l1.5-1.5a3.5 3.5 0 0 1 5 5L13 10M10 13l-1.5 1.5a3.5 3.5 0 0 1-5-5L5 8",
  image: "M2 3h14v12H2zM2 13l4-4 3 3 3-3 4 4M11.5 6.5h.01",
  quote: "M3 5h4v4c0 2-1 3.500-3 4M11 5h4v4c0 2-1 3.500-3 4",
  codeBlock: "M2 3h14v12H2zM7 7L5 9l2 2M11 7l2 2-2 2",
  rule: "M2 9h14M5 4h8M5 14h8",
  table: "M2 3h14v12H2zM2 7h14M2 11h14M9 3v12",
  undo: "M6 4L3 7l3 3M3 7h8a4 4 0 0 1 0 8H8",
  redo: "M12 4l3 3-3 3M15 7H7a4 4 0 0 0 0 8h3",
} as const;

export type EditorIconName = keyof typeof PATHS;

export function EditorIcon({ name }: { name: EditorIconName }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
