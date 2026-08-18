import type PptxGenJS from "pptxgenjs";

import type { BentoDoc, ChartElement } from "../model";
import { formatColor, isLightBg, pxToInches } from "./export-units";

const DEFAULT_CHART_PALETTE = ["#6366f1", "#94a3b8", "#f59e0b", "#10b981", "#f43f5e", "#0ea5e9"];

/**
 * Add a bento chart element (ECharts JSON option) as a native pptx chart.
 * Only the standard bento presets (bar/line/pie/scatter) are mapped; options
 * outside that shape are skipped with a warning. Axis/legend text follows the
 * slide background (light text on dark, dark on light).
 */
export function addChartElement(
  slide: PptxGenJS.Slide,
  element: ChartElement,
  doc: BentoDoc,
  slideBackground: string,
): void {
  const mapped = mapChartData(element.option, element.preset);
  if (!mapped) {
    console.warn("pptx export: skipping chart with unmappable option");
    return;
  }

  const lightBg = isLightBg(slideBackground);
  const ink = lightBg ? "1e293b" : "f1f5f9";
  const axisLine = lightBg ? "94a3b8" : "64748b";
  const gridLine = lightBg ? "e2e8f0" : "334155";

  slide.addChart(mapped.type, mapped.data, {
    x: pxToInches(element.x),
    y: pxToInches(element.y),
    w: pxToInches(element.w),
    h: pxToInches(element.h),
    chartColors: chartColors(doc),
    showLegend: mapped.seriesCount > 1,
    catAxisLabelColor: ink,
    valAxisLabelColor: ink,
    legendColor: ink,
    dataLabelColor: ink,
    catAxisLineColor: axisLine,
    valAxisLineColor: axisLine,
    valGridLine: { color: gridLine },
    catGridLine: { color: gridLine },
  });
}

interface ChartDataMapped {
  type: "bar" | "line" | "pie" | "scatter";
  data: unknown[];
  seriesCount: number;
}

function chartColors(doc: BentoDoc): string[] {
  const palette = doc.theme.chartPalette ?? DEFAULT_CHART_PALETTE;
  return palette.map(formatColor);
}

function mapChartData(option: Record<string, unknown>, preset?: string): ChartDataMapped | null {
  const series = readSeries(option);
  const first = series[0];
  if (!first) {
    return null;
  }

  const kind = chartKindOf(first, preset);
  if (kind === "pie") {
    return mapPieSeries(first);
  }
  if (kind === "scatter") {
    return mapScatterSeries(series);
  }
  if (kind === "bar" || kind === "line") {
    return mapCategorySeries(kind, series, readLabels(option));
  }
  return null;
}

function chartKindOf(
  series: Record<string, unknown>,
  preset?: string,
): "bar" | "line" | "pie" | "scatter" | null {
  const raw = typeof series.type === "string" ? series.type : preset;
  switch (raw) {
    case "bar":
    case "line":
    case "pie":
    case "scatter":
      return raw;
    default:
      return null;
  }
}

function mapPieSeries(series: Record<string, unknown>): ChartDataMapped | null {
  const points = Array.isArray(series.data) ? series.data : [];
  const labels: string[] = [];
  const values: number[] = [];
  for (const point of points) {
    if (typeof point === "object" && point !== null && "name" in point && "value" in point) {
      labels.push(String(point.name));
      values.push(Number(point.value));
    }
  }
  if (values.length === 0) {
    return null;
  }
  return {
    type: "pie",
    data: [{ name: String(series.name ?? ""), labels, values }],
    seriesCount: 1,
  };
}

function mapScatterSeries(series: Array<Record<string, unknown>>): ChartDataMapped | null {
  // pptxgenjs scatter shape: data[0] is the shared X-axis (plain number array),
  // data[1..n] are the Y series. It skips data[0] when drawing series, so the
  // X entry is mandatory even for a single series.
  const points = series.flatMap((entry) => scatterValues(entry.data));
  if (points.length === 0) {
    return null;
  }
  if (series.length > 1) {
    // one shared X array can't represent independent per-series X values, so
    // merge multi-series scatter into a single series rather than misalign it
    console.warn("pptx export: merging multi-series scatter into one series");
  }
  const name = String(series[0]?.name ?? "");
  return {
    type: "scatter",
    data: [
      { name: "X-Axis", values: points.map((point) => point.x) },
      { name, values: points.map((point) => point.y) },
    ],
    seriesCount: 1,
  };
}

function mapCategorySeries(
  kind: "bar" | "line",
  series: Array<Record<string, unknown>>,
  labels: string[],
): ChartDataMapped | null {
  const data = series
    .map((entry) => ({ name: String(entry.name ?? ""), labels, values: numberArray(entry.data) }))
    .filter((entry) => entry.values.length > 0);
  if (data.length === 0) {
    return null;
  }
  return { type: kind, data, seriesCount: data.length };
}

function readSeries(option: Record<string, unknown>): Array<Record<string, unknown>> {
  const series = option.series;
  if (!Array.isArray(series)) {
    return [];
  }
  return series.filter(
    (entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null,
  );
}

function readLabels(option: Record<string, unknown>): string[] {
  const xAxis = option.xAxis;
  if (typeof xAxis !== "object" || xAxis === null || !("data" in xAxis)) {
    return [];
  }
  const data = xAxis.data;
  if (!Array.isArray(data)) {
    return [];
  }
  return data.map(String);
}

function numberArray(data: unknown): number[] {
  if (!Array.isArray(data)) {
    return [];
  }
  return data.filter((value): value is number => typeof value === "number");
}

function scatterValues(data: unknown): Array<{ x: number; y: number }> {
  if (!Array.isArray(data)) {
    return [];
  }
  const points: Array<{ x: number; y: number }> = [];
  for (const entry of data) {
    // ECharts scatter points are [x, y] tuples or { value: [x, y] } objects
    const pair = Array.isArray(entry)
      ? entry
      : typeof entry === "object" &&
          entry !== null &&
          "value" in entry &&
          Array.isArray(entry.value)
        ? entry.value
        : null;
    const x = pair?.[0];
    const y = pair?.[1];
    if (typeof x === "number" && typeof y === "number") {
      points.push({ x, y });
    }
  }
  return points;
}
