import { parseFragment } from "parse5";
import type PptxGenJS from "pptxgenjs";

interface RunStyle {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
}

interface FragmentNode {
  nodeName: string;
  tagName?: string;
  value?: string;
  attrs?: Array<{ name: string; value: string }>;
  childNodes?: FragmentNode[];
}

/**
 * Convert a bento text element's sanitized inline HTML into pptxgenjs
 * rich-text runs. Only bento's own rich-text features are mapped — tag-driven
 * styles (b/strong, i/em, u, s) and <br>. Span attributes are ignored on
 * purpose: the bento editor strips them at render time, so the export should
 * not show them either.
 */
export function htmlToRuns(
  html: string,
  baseColor: string,
  baseBold: boolean,
): PptxGenJS.TextProps[] {
  const fragment: unknown = parseFragment(html);
  const runs: PptxGenJS.TextProps[] = [];
  const base: RunStyle = { bold: baseBold, italic: false, underline: false, strike: false };
  walkChildren(fragment, base, baseColor, runs);
  return runs;
}

function walkChildren(
  node: unknown,
  style: RunStyle,
  baseColor: string,
  runs: PptxGenJS.TextProps[],
): void {
  if (!isFragmentNode(node)) {
    return;
  }
  const children = node.childNodes ?? [];
  for (const child of children) {
    walkNode(child, style, baseColor, runs);
  }
}

function walkNode(
  node: unknown,
  style: RunStyle,
  baseColor: string,
  runs: PptxGenJS.TextProps[],
): void {
  if (!isFragmentNode(node)) {
    return;
  }

  if (node.nodeName === "#text") {
    pushText(node.value ?? "", style, baseColor, runs);
    return;
  }

  if (node.tagName === "br") {
    // breakLine belongs on the preceding run; emit an empty run when there is none
    const last = runs[runs.length - 1];
    if (last) {
      last.options = { ...last.options, breakLine: true };
    } else {
      runs.push({ text: "", options: { breakLine: true } });
    }
    return;
  }

  walkChildren(node, nextStyle(node, style), baseColor, runs);
}

function nextStyle(node: FragmentNode, style: RunStyle): RunStyle {
  const next: RunStyle = { ...style };
  switch (node.tagName) {
    case "b":
    case "strong":
      next.bold = true;
      break;
    case "i":
    case "em":
      next.italic = true;
      break;
    case "u":
      next.underline = true;
      break;
    case "s":
      next.strike = true;
      break;
    default:
      // span/div/p and anything else: transparent, inherit the current style
      break;
  }
  return next;
}

function pushText(
  text: string,
  style: RunStyle,
  baseColor: string,
  runs: PptxGenJS.TextProps[],
): void {
  if (text === "") {
    return;
  }
  const options: PptxGenJS.TextPropsOptions = {
    bold: style.bold,
    italic: style.italic,
    color: baseColor,
  };
  if (style.underline) {
    options.underline = { style: "sng" };
  }
  if (style.strike) {
    options.strike = true;
  }
  runs.push({ text, options });
}

function isFragmentNode(value: unknown): value is FragmentNode {
  return typeof value === "object" && value !== null && "nodeName" in value;
}

/**
 * Strip bento's sanitized inline HTML to plain text (`<br>` becomes a
 * newline). Used for targets that only accept flat text (table cells).
 */
export function htmlToPlainText(html: string): string {
  const fragment: unknown = parseFragment(html);
  const parts: string[] = [];
  collectText(fragment, parts);
  return parts.join("");
}

function collectText(node: unknown, parts: string[]): void {
  if (!isFragmentNode(node)) {
    return;
  }
  if (node.nodeName === "#text") {
    parts.push(node.value ?? "");
    return;
  }
  if (node.tagName === "br") {
    parts.push("\n");
    return;
  }
  const children = node.childNodes ?? [];
  for (const child of children) {
    collectText(child, parts);
  }
}
