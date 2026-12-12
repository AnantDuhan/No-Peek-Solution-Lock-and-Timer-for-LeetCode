/**
 * Visual tokens shared by the on-page UI (ui.ts, which can't use Tailwind
 * because it lives in a shadow root) and the popup and dashboard (index.css
 * @theme, which repeats these values; keep the two in step).
 *
 * The idea: No Peek covers answers the way painter's tape covers what you
 * shouldn't touch. Blue tape marks anything locked; deep ink is everything else.
 */
export const COLORS = {
  tape: "#4A93DD",
  tapeHi: "#7AB1E8",
  tapeInk: "#0A1F3A",
  ink900: "#0E1726",
  ink800: "#162236",
  ink700: "#24324A",
  muted: "#8494AD",
  paper: "#EDF1F6",
  go: "#4CC38A",
  hold: "#F0B44C",
  stop: "#F0626B",
} as const;

/** Torn ends for a strip of tape. */
export const TAPE_CLIP =
  "polygon(0px 0%, 4px 12.5%, 1px 25%, 5px 37.5%, 0px 50%, 3px 62.5%, 1px 75%, 5px 87.5%, 0px 100%, " +
  "calc(100% - 1px) 100%, calc(100% - 3px) 87.5%, calc(100% - 0px) 75%, calc(100% - 5px) 62.5%, " +
  "calc(100% - 1px) 50%, calc(100% - 4px) 37.5%, calc(100% - 0px) 25%, calc(100% - 5px) 12.5%, calc(100% - 1px) 0%)";

/** Faint paper fibres, so the tape reads as tape rather than a flat button. */
export const TAPE_TEXTURE =
  "repeating-linear-gradient(90deg, rgba(255,255,255,.07) 0 1px, transparent 1px 4px), " +
  "linear-gradient(180deg, rgba(255,255,255,.14), rgba(255,255,255,0) 40%, rgba(0,0,0,.06))";

/** Font families registered by fonts.ts (page) and index.css (extension pages). */
export const FONT_DISPLAY = `"NP Big Shoulders", "Arial Narrow", "Roboto Condensed", sans-serif`;
export const FONT_TEXT = `"NP Atkinson", system-ui, -apple-system, "Segoe UI", sans-serif`;
