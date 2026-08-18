import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const SLIDE_PATH_PATTERN = /^ppt\/slides\/slide\d+\.xml$/;
const EFFECT_PATTERN = /<a:effectLst>\s*<a:outerShdw[\s\S]*?<\/a:outerShdw>\s*<\/a:effectLst>/;
const SHAPE_PATTERN = /<p:sp>[\s\S]*?<\/p:sp>/g;
const RUN_PATTERN = /<a:rPr((?:\s[^>]*)?)(\/>|>([\s\S]*?)<\/a:rPr>)/g;

/**
 * Move text shadows from shape level to run level in finished pptx bytes.
 *
 * pptxgenjs applies text shadows at the shape level (spPr/effectLst), which
 * paints the shadow around the whole transparent text box; bento's
 * text-shadow hugs the glyphs. OOXML also admits run-level shadows
 * (rPr/effectLst), so every text shape's spPr shadow is moved into each of
 * its text runs. Shape shadows are left untouched.
 */
export function migrateTextShadows(file: Uint8Array): Uint8Array {
  const entries = unzipSync(file);
  let changed = false;
  for (const path of Object.keys(entries)) {
    if (!SLIDE_PATH_PATTERN.test(path)) {
      continue;
    }
    const entry = entries[path];
    if (!entry) {
      continue;
    }
    const xml = strFromU8(entry);
    const migrated = migrateSlideXml(xml);
    if (migrated !== xml) {
      entries[path] = strToU8(migrated);
      changed = true;
    }
  }
  return changed ? zipSync(entries) : file;
}

function migrateSlideXml(xml: string): string {
  return xml.replace(SHAPE_PATTERN, (sp) => migrateShape(sp));
}

function migrateShape(sp: string): string {
  // shapes without text runs keep their shape-level shadow (correct semantics)
  if (!sp.includes("<a:t>")) {
    return sp;
  }
  const effect = sp.match(EFFECT_PATTERN)?.[0];
  if (!effect) {
    return sp;
  }
  return injectIntoRuns(sp.replace(effect, ""), effect);
}

function injectIntoRuns(sp: string, effect: string): string {
  return sp.replace(RUN_PATTERN, (match, attrs: string, tail: string, inner?: string) => {
    if (tail === "/>") {
      return `<a:rPr${attrs}>${effect}</a:rPr>`;
    }
    if (inner === undefined) {
      return match;
    }
    // schema order inside rPr places effectLst after the fill, before fonts
    const fillEnd = inner.lastIndexOf("</a:solidFill>");
    if (fillEnd === -1) {
      return `<a:rPr${attrs}>${effect}${inner}</a:rPr>`;
    }
    const at = fillEnd + "</a:solidFill>".length;
    return `<a:rPr${attrs}>${inner.slice(0, at)}${effect}${inner.slice(at)}</a:rPr>`;
  });
}
