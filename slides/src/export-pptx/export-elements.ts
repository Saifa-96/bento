import type PptxGenJS from "pptxgenjs";

import type {
  BentoDoc,
  CodeElement,
  ImageElement,
  MediaElement,
  ShadowSpec,
  ShapeElement,
  SlideElement,
  SvgElement,
  TextElement,
} from "../model";
import { imageToBase64, renderShapeToPng, renderSvgToPng } from "./export-canvas";
import { addChartElement } from "./export-chart";
import { addTableElement } from "./export-table";
import {
  formatColor,
  isVisibleColor,
  opacityToTransparency,
  pxToInches,
  pxToPt,
} from "./export-units";
import { htmlToRuns } from "./html-to-runs";
import { CODE_COLORS } from "../code";
import { tokenize } from "../../../kernel/src/tokenize.ts";

/**
 * Convert a bento shadow spec to pptxgenjs shadow options. A stack of shadows
 * exports only its first entry — pptxgenjs admits a single shadow per shape.
 */
function shadowOptions(
  shadow: ShadowSpec | ShadowSpec[] | undefined,
): PptxGenJS.ShadowProps | undefined {
  const first = Array.isArray(shadow) ? shadow[0] : shadow;
  if (!first) {
    return undefined;
  }
  const offsetX = first.x ?? 0;
  const offsetY = first.y ?? 0;
  const { color, alpha } = shadowColor(first.color);
  const angle = shadowAngle(offsetX, offsetY);
  const offset = pxToPt(Math.hypot(offsetX, offsetY));
  return {
    type: "outer",
    blur: pxToPt(first.blur),
    // pptxgenjs's text-shadow path falsy-defaults 0 → 270°/4pt (`angle || 270`,
    // `offset || 4`), which would shove centered glows upward; nudge zeros
    // past the check instead (0.0001pt ≈ 0.1 EMU, invisible).
    angle: angle === 0 ? 0.0001 : angle,
    offset: offset === 0 ? 0.0001 : offset,
    color,
    opacity: alpha ?? 1,
  };
}

function shadowAngle(x: number, y: number): number {
  if (x === 0 && y === 0) {
    return 0;
  }
  const degrees = (Math.atan2(y, x) * 180) / Math.PI;
  return Math.round((degrees + 360) % 360);
}

/**
 * Split a CSS color into a pptxgenjs hex plus its alpha, when present (rgba).
 * A shadow with no color at all (a hand-edited deck can still carry one past
 * the sanitizer before the `key in out` fix) degrades to opaque black rather
 * than killing the whole export.
 */
function shadowColor(css: string | undefined): { color: string; alpha: number | undefined } {
  if (css === undefined) {
    return { color: "000000", alpha: undefined };
  }
  const rgb = css.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?\)/);
  const r = rgb?.[1];
  const g = rgb?.[2];
  const b = rgb?.[3];
  const alpha = rgb?.[4];
  if (r && g && b) {
    const hex = [r, g, b].map((v) => Number(v).toString(16).padStart(2, "0")).join("");
    return { color: hex, alpha: alpha !== undefined ? Number(alpha) : undefined };
  }
  return { color: formatColor(css), alpha: undefined };
}

/**
 * Add one bento slide element to the pptx slide.
 */
export async function addSlideElement(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  element: SlideElement,
  doc: BentoDoc,
  slideBackground: string,
): Promise<void> {
  switch (element.type) {
    case "text":
      addTextElement(slide, element);
      return;
    case "shape":
      addShapeElement(slide, pptx, element);
      return;
    case "image":
      await addImageElement(slide, element, doc);
      return;
    case "svg":
      await addSvgElement(slide, element, doc);
      return;
    case "chart":
      addChartElement(slide, element, doc, slideBackground);
      return;
    case "table":
      addTableElement(slide, element);
      return;
    case "code":
      addCodeElement(slide, element);
      return;
    case "media":
      addMediaElement(slide, element, doc);
      return;
  }
}

function addTextElement(slide: PptxGenJS.Slide, element: TextElement): void {
  const runs = htmlToRuns(element.html, formatColor(element.color), element.fontWeight >= 600);
  // empty content renders as a layout placeholder prompt in the editor — not exported
  if (runs.length === 0) {
    return;
  }

  slide.addText(runs, {
    x: pxToInches(element.x),
    y: pxToInches(element.y),
    w: pxToInches(element.w),
    h: pxToInches(element.h),
    margin: 0,
    fontSize: pxToPt(element.fontSize),
    align: element.align,
    valign: element.valign,
    lineSpacingMultiple: element.lineHeight,
    charSpacing: element.letterSpacing === undefined ? undefined : pxToPt(element.letterSpacing),
    rotate: element.rotation === 0 ? undefined : element.rotation,
    transparency: opacityToTransparency(element.opacity),
    shadow: shadowOptions(element.shadow),
  });
}

/**
 * A code element: the kernel tokenizer (same tier the canvas uses) maps each
 * token to a coloured run via CODE_COLORS, mirroring renderCodeInto. Keywords
 * and calls carry bold on canvas; PowerPoint keeps the weight per-run too.
 */
function addCodeElement(slide: PptxGenJS.Slide, element: CodeElement): void {
  if (!element.content) return;
  const plain = formatColor(element.color);
  const runs: PptxGenJS.TextProps[] = [];
  for (const tok of tokenize(element.content, element.grammarName ?? "js")) {
    const hex = CODE_COLORS[tok.t] || plain;
    const bold = tok.t === "k" || tok.t === "f";
    // a token may straddle newlines (whitespace runs); pptxgenjs breaks lines
    // on explicit breakLine flags, not on "\n" inside run text
    const parts = tok.v.split("\n");
    parts.forEach((p: string, i: number) => {
      runs.push({
        text: p,
        options: { color: hex, bold, breakLine: i < parts.length - 1 || undefined },
      });
    });
  }
  if (runs.length === 0) return;
  slide.addText(runs, {
    x: pxToInches(element.x),
    y: pxToInches(element.y),
    w: pxToInches(element.w),
    h: pxToInches(element.h),
    margin: 0,
    fontFace: element.fontFamily,
    fontSize: pxToPt(element.fontSize),
    align: element.align,
    valign: element.valign,
    lineSpacingMultiple: element.lineHeight,
    rotate: element.rotation === 0 ? undefined : element.rotation,
    transparency: opacityToTransparency(element.opacity),
    shadow: shadowOptions(element.shadow),
  });
}

function addShapeElement(slide: PptxGenJS.Slide, pptx: PptxGenJS, element: ShapeElement): void {
  // freeform paths and gradient fills have no native pptx shape — rasterize
  if (element.shape === "path" || element.fillGradient !== undefined) {
    slide.addImage({
      data: renderShapeToPng(element),
      x: pxToInches(element.x),
      y: pxToInches(element.y),
      w: pxToInches(element.w),
      h: pxToInches(element.h),
      rotate: element.rotation === 0 ? undefined : element.rotation,
      transparency: opacityToTransparency(element.opacity),
      shadow: shadowOptions(element.shadow),
    });
    return;
  }

  slide.addShape(shapeTypeFor(pptx, element), {
    x: pxToInches(element.x),
    y: pxToInches(element.y),
    w: pxToInches(element.w),
    h: pxToInches(element.h),
    fill: isVisibleColor(element.fill)
      ? { color: formatColor(element.fill), transparency: opacityToTransparency(element.opacity) }
      : undefined,
    line: lineOptionsFor(element),
    rectRadius:
      element.shape === "rect" && element.radius > 0 ? pxToInches(element.radius) : undefined,
    rotate: element.rotation === 0 ? undefined : element.rotation,
    shadow: shadowOptions(element.shadow),
  });
}

function shapeTypeFor(pptx: PptxGenJS, element: ShapeElement): PptxGenJS.ShapeType {
  switch (element.shape) {
    case "rect":
      return element.radius > 0 ? pptx.ShapeType.roundRect : pptx.ShapeType.rect;
    case "ellipse":
      return pptx.ShapeType.ellipse;
    case "triangle":
      return pptx.ShapeType.triangle;
    case "line":
      return pptx.ShapeType.line;
    case "arrow":
      return pptx.ShapeType.rightArrow;
    case "path":
      // unreachable — paths are rasterized above
      return pptx.ShapeType.rect;
  }
}

function lineOptionsFor(element: ShapeElement): PptxGenJS.ShapeLineProps | undefined {
  if (!isVisibleColor(element.stroke) || element.strokeWidth <= 0) {
    return undefined;
  }
  return {
    color: formatColor(element.stroke),
    width: pxToPt(element.strokeWidth),
    dashType: dashTypeFor(element.strokeStyle),
    beginArrowType: arrowTypeFor(element.lineStart),
    endArrowType: arrowTypeFor(element.lineEnd),
  };
}

function dashTypeFor(style: ShapeElement["strokeStyle"]): "dash" | "sysDot" | undefined {
  switch (style) {
    case "dashed":
      return "dash";
    case "dotted":
      return "sysDot";
    default:
      return undefined;
  }
}

function arrowTypeFor(ending: ShapeElement["lineStart"]): "arrow" | "oval" | undefined {
  switch (ending) {
    case "arrow":
      return "arrow";
    case "dot":
      return "oval";
    default:
      // "bar" has no pptxgenjs counterpart — dropped
      return undefined;
  }
}

async function addImageElement(
  slide: PptxGenJS.Slide,
  element: ImageElement,
  doc: BentoDoc,
): Promise<void> {
  const src = resolveAssetSrc(element.src, doc);
  if (!src) {
    console.warn("pptx export: skipping image with unresolvable src");
    return;
  }
  let data: string;
  try {
    data = await imageToBase64(src, element.radius, element.w, element.h);
  } catch (err) {
    // A deck authored in a host app can carry app-relative image URLs
    // (`/api/...`) that are unreachable where the export runs — offline, a
    // different origin, a dev box without the API. One unreachable image
    // must not kill the whole export: skip it, say so, let the rest through.
    console.warn(`pptx export: skipping image that failed to load (${src.slice(0, 100)}):`, err);
    return;
  }
  slide.addImage({
    data,
    x: pxToInches(element.x),
    y: pxToInches(element.y),
    w: pxToInches(element.w),
    h: pxToInches(element.h),
    sizing: sizingFor(element),
    rotate: element.rotation === 0 ? undefined : element.rotation,
    transparency: opacityToTransparency(element.opacity),
    shadow: shadowOptions(element.shadow),
  });
}

function sizingFor(
  element: ImageElement,
): { type: "cover" | "contain"; w: number; h: number } | undefined {
  if (element.fit === "fill") {
    return undefined;
  }
  return { type: element.fit, w: pxToInches(element.w), h: pxToInches(element.h) };
}

async function addSvgElement(
  slide: PptxGenJS.Slide,
  element: SvgElement,
  doc: BentoDoc,
): Promise<void> {
  const markup = element.markup ?? (element.asset ? doc.assets?.[element.asset] : undefined);
  if (!markup?.includes("<")) {
    console.warn("pptx export: skipping svg element without markup");
    return;
  }
  const data = await renderSvgToPng(markup, element.w, element.h);
  slide.addImage({
    data,
    x: pxToInches(element.x),
    y: pxToInches(element.y),
    w: pxToInches(element.w),
    h: pxToInches(element.h),
    rotate: element.rotation === 0 ? undefined : element.rotation,
    transparency: opacityToTransparency(element.opacity),
    shadow: shadowOptions(element.shadow),
  });
}

function resolveAssetSrc(src: string, doc: BentoDoc): string | null {
  if (!src.startsWith("asset:")) {
    return src;
  }
  const key = src.slice("asset:".length);
  return doc.assets?.[key] ?? null;
}

function addMediaElement(slide: PptxGenJS.Slide, element: MediaElement, doc: BentoDoc): void {
  const src = resolveAssetSrc(element.src, doc);
  if (!src) {
    console.warn("pptx export: skipping media with unresolvable src");
    return;
  }
  const poster = element.poster ? resolveAssetSrc(element.poster, doc) : null;
  // autoplay/loop/muted/controls have no pptxgenjs counterpart — dropped
  slide.addMedia({
    type: element.kind,
    ...(src.startsWith("data:") ? { data: src } : { path: src }),
    extn: mediaExtension(src),
    cover: poster ?? undefined,
    x: pxToInches(element.x),
    y: pxToInches(element.y),
    w: pxToInches(element.w),
    h: pxToInches(element.h),
  });
}

/**
 * Extract a file extension from an embedded data URI (pptxgenjs needs one
 * when there is no file path), e.g. data:video/mp4 → "mp4".
 */
function mediaExtension(src: string): string | undefined {
  const match = src.match(/^data:[a-z]+\/([a-z0-9]+)/i);
  return match?.[1];
}
