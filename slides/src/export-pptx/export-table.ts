import type PptxGenJS from "pptxgenjs";

import type { TableCell, TableElement } from "../model";
import { formatColor, pxToInches, pxToPt } from "./export-units";
import { htmlToPlainText } from "./html-to-runs";

/**
 * Add a bento table element as a native pptx table. Cell HTML is flattened to
 * plain text; header row, zebra striping, per-cell overrides and column
 * weights are carried over.
 */
export function addTableElement(slide: PptxGenJS.Slide, element: TableElement): void {
  const style = element.style;
  const rows = element.rows.map((row, rowIndex) =>
    row.cells.map((cell) => tableCellFor(cell, rowIndex, element)),
  );

  slide.addTable(rows, {
    x: pxToInches(element.x),
    y: pxToInches(element.y),
    w: pxToInches(element.w),
    colW: columnWidths(element),
    fontSize: pxToPt(style.fontSize),
    color: formatColor(style.color),
    valign: "middle",
    margin: [
      pxToPt(style.cellPadY),
      pxToPt(style.cellPadX),
      pxToPt(style.cellPadY),
      pxToPt(style.cellPadX),
    ],
    border: { type: "solid", color: formatColor(style.borderColor), pt: pxToPt(style.borderWidth) },
  });
}

function tableCellFor(
  cell: TableCell,
  rowIndex: number,
  element: TableElement,
): PptxGenJS.TableCell {
  const style = element.style;
  const isHeader = element.header && rowIndex === 0;
  const fill = cell.bg ?? (isHeader ? style.headerBg : zebraFill(rowIndex, element));
  const color = cell.color ?? (isHeader ? style.headerColor : style.color);

  return {
    text: htmlToPlainText(cell.html),
    options: {
      bold: cell.bold ?? isHeader,
      color: formatColor(color),
      fill: fill ? { color: formatColor(fill) } : undefined,
      align: cell.align ?? "left",
    },
  };
}

function zebraFill(rowIndex: number, element: TableElement): string | undefined {
  const zebra = element.style.zebra;
  if (!zebra || (element.header && rowIndex === 0)) {
    return undefined;
  }
  const bodyIndex = element.header ? rowIndex - 1 : rowIndex;
  return bodyIndex % 2 === 1 ? zebra : undefined;
}

function columnWidths(element: TableElement): number[] {
  const totalInches = pxToInches(element.w);
  const totalWeight = element.columns.reduce((sum, column) => sum + column.w, 0);
  if (totalWeight <= 0) {
    return [];
  }
  return element.columns.map((column) => (totalInches * column.w) / totalWeight);
}
