import { defaultSchema, type Options } from "rehype-sanitize";

/**
 * Schema di sanitizzazione dell'HTML incorporato (base: lo schema GitHub di rehype-sanitize).
 * Già esclusi dalla base: script, iframe, object, embed, form, event handler `on*`, `style`,
 * URL con schemi diversi da http/https/mailto. Aggiungiamo solo `video` (con `src`),
 * che il renderer inoltra comunque al modulo multimediale e mai direttamente al DOM.
 */
export const sanitizeSchema: Options = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "video"],
  attributes: {
    ...defaultSchema.attributes,
    video: ["src", "title"],
  },
};
