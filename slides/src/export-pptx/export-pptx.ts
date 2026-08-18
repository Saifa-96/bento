import PptxGenJS from "pptxgenjs";

import type { BentoDoc } from "../model";
import { addSlideElement } from "./export-elements";
import { formatColor, pxToInches, sampleColor } from "./export-units";
import { migrateTextShadows } from "./fix-text-shadow";

export const PPTX_MIME =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";

/**
 * Export a bento document to a `.pptx` blob.
 *
 * Hidden slides and interactive states are skipped (matching bento's own PDF
 * export semantics) and slide notes are carried over. Runs in the browser —
 * rasterizing images/gradients/svg uses canvas. Text shadows are moved from
 * shape level into the text runs afterwards so they hug the glyphs like
 * bento's text-shadow (see fix-text-shadow.ts). The CALLER decides what to do
 * with the blob — download it, upload it, or hand it to the host.
 */
export async function exportPptx(doc: BentoDoc): Promise<Blob> {
  const pptx = new PptxGenJS();
  const layoutName = "BENTO_LAYOUT";
  pptx.defineLayout({
    name: layoutName,
    width: pxToInches(doc.size.width),
    height: pxToInches(doc.size.height),
  });
  pptx.layout = layoutName;

  // document metadata: bento title/meta → pptx core properties (pptxgenjs has
  // no keywords property, so doc.meta.keywords is not exported)
  pptx.title = doc.title;
  if (doc.meta?.author) {
    pptx.author = doc.meta.author;
  }
  if (doc.meta?.company) {
    pptx.company = doc.meta.company;
  }
  if (doc.meta?.subject) {
    pptx.subject = doc.meta.subject;
  }

  const exportableSlides = doc.slides.filter((slideDoc) => !slideDoc.hidden && !slideDoc.stateOf);
  if (!exportableSlides.length) throw new Error("the deck has no exportable slides");
  for (const slideDoc of exportableSlides) {
    const slide = pptx.addSlide();
    slide.background = { fill: backgroundColor(slideDoc.background, doc) };

    const elements = slideDoc.elements;
    for (const element of elements) {
      await addSlideElement(slide, pptx, element, doc, slideDoc.background);
    }

    if (slideDoc.notes) {
      slide.addNotes(slideDoc.notes);
    }
  }

  const output = await pptx.write({ outputType: "arraybuffer" });
  if (!(output instanceof ArrayBuffer)) {
    throw new Error("pptx export: unexpected pptxgenjs write output");
  }
  const bytes = migrateTextShadows(new Uint8Array(output));
  // copy into an ArrayBuffer-backed view — fflate's loose Uint8Array typing
  // otherwise fails BlobPart's ArrayBufferView<ArrayBuffer> requirement
  return new Blob([new Uint8Array(bytes)], { type: PPTX_MIME });
}

/**
 * Trigger a browser download of a .pptx blob (the editor menu's default
 * consumption; hosts embedding bento may prefer uploading the blob).
 */
export function downloadPptx(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

/**
 * Resolve a slide background to a solid hex color for pptxgenjs (a gradient
 * falls back to its first stop, then the theme background, then white).
 */
function backgroundColor(slideBackground: string, doc: BentoDoc): string {
  const color = sampleColor(slideBackground) ?? sampleColor(doc.theme.background) ?? "#ffffff";
  return formatColor(color);
}
