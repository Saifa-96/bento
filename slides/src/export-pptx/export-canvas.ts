import type { GradientFill, ShapeElement } from "../model";

import { isVisibleColor } from "./export-units";

const DPR = 2;

/**
 * Rasterize an image into the element box, applying bento's fit semantics
 * ('cover' crops to fill, 'contain' letterboxes, 'fill' stretches) and, when
 * positive, a rounded-corner clip — returning a PNG whose aspect equals the
 * BOX.
 *
 * Why rasterize instead of pptxgenjs's `sizing: {type:'cover'}`: its crop
 * math runs on the shape's own cx/cy (it never decodes the image), so when
 * the sizing box equals the shape box — always, here — every crop percentage
 * comes out zero and a 16:9 source in a 4:3 frame ships as pure vertical
 * stretch. We know the natural size (we load the image anyway), so the fit
 * is baked into pixels and the export needs no sizing hint at all.
 *
 * `fill` with no radius is the one case that needs no rasterization — the
 * original bytes pass through untouched.
 */
export async function imageToBase64(
  src: string,
  radius: number,
  displayW: number,
  displayH: number,
  fit: "cover" | "contain" | "fill",
): Promise<string> {
  if (radius <= 0 && fit === "fill") {
    return src;
  }
  const img = await loadImage(src);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(displayW * DPR));
  canvas.height = Math.max(1, Math.round(displayH * DPR));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("pptx export: canvas 2d context unavailable");
  }
  ctx.scale(DPR, DPR);

  if (radius > 0) {
    ctx.beginPath();
    ctx.roundRect(0, 0, displayW, displayH, radius);
    ctx.clip();
  }

  const nw = img.naturalWidth;
  const nh = img.naturalHeight;
  if (nw > 0 && nh > 0) {
    if (fit === "contain") {
      const scale = Math.min(displayW / nw, displayH / nh);
      const dw = nw * scale;
      const dh = nh * scale;
      ctx.drawImage(img, (displayW - dw) / 2, (displayH - dh) / 2, dw, dh);
    } else if (fit === "cover") {
      const scale = Math.max(displayW / nw, displayH / nh);
      const dw = nw * scale;
      const dh = nh * scale;
      ctx.drawImage(img, (displayW - dw) / 2, (displayH - dh) / 2, dw, dh);
    } else {
      ctx.drawImage(img, 0, 0, displayW, displayH);
    }
  }
  return canvas.toDataURL("image/png");
}

/**
 * Rasterize a shape that pptxgenjs cannot express natively (gradient fills,
 * freeform paths). Returns a PNG data URI.
 */
export function renderShapeToPng(element: ShapeElement): string {
  const canvas = document.createElement("canvas");
  canvas.width = element.w * DPR;
  canvas.height = element.h * DPR;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("pptx export: canvas 2d context unavailable");
  }
  ctx.scale(DPR, DPR);

  if (element.shape === "path") {
    fillAndStrokeSvgPath(ctx, element);
  } else {
    traceShapePath(ctx, element);
    fillAndStroke(ctx, element);
  }

  return canvas.toDataURL("image/png");
}

/**
 * Rasterize raw SVG markup to a PNG data URI sized to the element box.
 */
export async function renderSvgToPng(markup: string, w: number, h: number): Promise<string> {
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  const img = await loadImage(src);
  const canvas = document.createElement("canvas");
  canvas.width = w * DPR;
  canvas.height = h * DPR;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("pptx export: canvas 2d context unavailable");
  }
  ctx.scale(DPR, DPR);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/png");
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("pptx export: failed to load image"));
    img.src = src;
  });
}

function traceShapePath(ctx: CanvasRenderingContext2D, element: ShapeElement): void {
  const { w, h } = element;
  ctx.beginPath();
  switch (element.shape) {
    case "rect":
      if (element.radius > 0) {
        ctx.roundRect(0, 0, w, h, element.radius);
      } else {
        ctx.rect(0, 0, w, h);
      }
      return;
    case "ellipse":
      ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      return;
    case "triangle":
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      return;
    case "line":
      ctx.moveTo(0, 0);
      ctx.lineTo(w, h);
      return;
    case "arrow":
      traceBlockArrow(ctx, w, h);
      return;
    case "path":
      // handled separately in fillAndStrokeSvgPath (needs a transform)
      return;
  }
}

/**
 * Trace a right-pointing block arrow (shaft + head) filling the element box.
 */
function traceBlockArrow(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const headW = Math.min(w * 0.4, h);
  const shaftTop = h * 0.3;
  const shaftBottom = h * 0.7;
  ctx.moveTo(0, shaftTop);
  ctx.lineTo(w - headW, shaftTop);
  ctx.lineTo(w - headW, 0);
  ctx.lineTo(w, h / 2);
  ctx.lineTo(w - headW, h);
  ctx.lineTo(w - headW, shaftBottom);
  ctx.lineTo(0, shaftBottom);
  ctx.closePath();
}

function fillAndStroke(ctx: CanvasRenderingContext2D, element: ShapeElement): void {
  if (element.fillGradient) {
    ctx.fillStyle = makeGradient(ctx, element.fillGradient, element.w, element.h);
    ctx.fill();
  } else if (isVisibleColor(element.fill)) {
    ctx.fillStyle = element.fill;
    ctx.fill();
  }

  if (isVisibleColor(element.stroke) && element.strokeWidth > 0) {
    ctx.lineWidth = element.strokeWidth;
    ctx.strokeStyle = element.stroke;
    ctx.stroke();
  }
}

function fillAndStrokeSvgPath(ctx: CanvasRenderingContext2D, element: ShapeElement): void {
  const pathData = element.d;
  if (!pathData || !element.pathBox) {
    return;
  }
  const [boxX, boxY, boxW, boxH] = element.pathBox;
  const scaleX = element.w / boxW;
  const scaleY = element.h / boxH;

  ctx.save();
  ctx.scale(scaleX, scaleY);
  ctx.translate(-boxX, -boxY);
  const path = new Path2D(pathData);

  if (element.fillGradient) {
    ctx.fillStyle = makeGradient(ctx, element.fillGradient, element.w, element.h);
    ctx.fill(path);
  } else if (isVisibleColor(element.fill)) {
    ctx.fillStyle = element.fill;
    ctx.fill(path);
  }

  if (isVisibleColor(element.stroke) && element.strokeWidth > 0) {
    // lineWidth is subject to the current transform; compensate with the mean scale
    ctx.lineWidth = element.strokeWidth / ((scaleX + scaleY) / 2);
    ctx.strokeStyle = element.stroke;
    ctx.stroke(path);
  }
  ctx.restore();
}

/**
 * Build a canvas linear gradient from a bento GradientFill. Bento angles use
 * the CSS convention (0 = bottom→top, 90 = left→right).
 */
function makeGradient(
  ctx: CanvasRenderingContext2D,
  gradient: GradientFill,
  w: number,
  h: number,
): CanvasGradient {
  const rad = ((gradient.angle - 90) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const halfW = w / 2;
  const halfH = h / 2;
  const length = Math.abs(halfW * cos) + Math.abs(halfH * sin);
  const canvasGradient = ctx.createLinearGradient(
    halfW - length * cos,
    halfH - length * sin,
    halfW + length * cos,
    halfH + length * sin,
  );
  for (const stop of gradient.stops) {
    canvasGradient.addColorStop(stop.at, stop.color);
  }
  return canvasGradient;
}
