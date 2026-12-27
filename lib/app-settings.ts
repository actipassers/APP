export const FONT_SIZES = ["small", "medium", "large"] as const;
export type FontSize = (typeof FONT_SIZES)[number];

export const DEFAULT_FONT_SIZE: FontSize = "medium";

export function parseFontSize(value: unknown): FontSize | null {
  const normalized = String(value || "").trim().toLowerCase();
  return FONT_SIZES.includes(normalized as FontSize)
    ? (normalized as FontSize)
    : null;
}

export function normalizeFontSize(value: unknown): FontSize {
  return parseFontSize(value) || DEFAULT_FONT_SIZE;
}

/** Tailwind's rem-based typography scales with the root font size. */
export function fontSizeRootPixels(size: FontSize): number {
  if (size === "small") return 14;
  if (size === "large") return 18;
  return 16;
}
