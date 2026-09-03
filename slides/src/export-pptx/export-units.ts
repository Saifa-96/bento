/**
 * Unit conversions for PPTX export: bento uses px (96 DPI), pptxgenjs uses
 * inches for geometry and points for font metrics.
 */

/**
 * Convert px to inches (96 DPI).
 */
export function pxToInches(px: number): number {
  return px / 96;
}

/**
 * Convert px to points (96 DPI: 1pt = 96/72 px).
 */
export function pxToPt(px: number): number {
  return (px * 72) / 96;
}

/**
 * Convert bento opacity (0-1) to pptxgenjs transparency (0-100).
 */
export function opacityToTransparency(opacity: number): number {
  return Math.round((1 - opacity) * 100);
}

/**
 * Strip the leading # from a hex color for pptxgenjs.
 */
/**
 * Convert a bento color to pptxgenjs's 6-digit hex (leading # stripped).
 *
 * rgba()/rgb() input is composited over WHITE: pptxgenjs color fields take
 * opaque hex only, and its own fallback for anything else is BLACK — a
 * 12%-alpha table border (bento's default style is rgba(30,42,58,0.14)) came
 * out as a solid black line plus one console warning per border. Compositing
 * over white is the faithful rendering on light fills, where translucent
 * chrome (borders, dividers) overwhelmingly sits; on a dark slide it is
 * lighter than truth, but still closer than black.
 */
const CSS_RGB_RE = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?\s*\)/

export function formatColor(color: string): string {
  const m = color.trim().match(CSS_RGB_RE)
  if (m) {
    const a = m[4] !== undefined ? Math.min(1, Math.max(0, Number(m[4]))) : 1
    const mix = (channel: number) =>
      Math.round(255 + (channel - 255) * a)
        .toString(16)
        .padStart(2, "0")
    return mix(Number(m[1])) + mix(Number(m[2])) + mix(Number(m[3]))
  }
  return color.replace(/^#/, "")
}

/**
 * True when a CSS color paints something (not "" / "transparent").
 */
export function isVisibleColor(color: string): boolean {
  return color !== "" && color !== "transparent";
}

/**
 * Extract the first hex color from a CSS background string (a gradient falls
 * back to its first stop). Tolerates a missing/undefined background — decks
 * from host pipelines can omit it, and the ?? fallbacks up the chain (theme
 * background, white) only work if this returns null instead of throwing on
 * `undefined.match`.
 */
export function sampleColor(css: string | undefined | null): string | null {
  const match = css?.match(/#[0-9a-fA-F]{3,8}/) ?? null;
  return match ? match[0] : null;
}

/**
 * True when a CSS background string reads as light (samples the first hex;
 * non-hex strings assume light).
 */
export function isLightBg(css: string): boolean {
  const hex = sampleColor(css) ?? "#ffffff";
  const { r, g, b } = hexToRgb(hex);
  return (r * 299 + g * 587 + b * 114) / 1000 >= 128;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const raw = hex.replace("#", "");
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  const value = Number.parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(value)) {
    return { r: 255, g: 255, b: 255 };
  }
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}
