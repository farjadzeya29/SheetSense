import type { CleanSalesRow } from '../types/analytics';

export interface ColumnSummaryStats {
  column: string;
  count: number;
  mean: number;
  median: number;
  std: number;
  min: number;
  p25: number;
  p75: number;
  p95: number;
  max: number;
  skewness: number;
}

export interface HistogramBin {
  label: string;
  rangeStart: number;
  rangeEnd: number;
  count: number;
}

export interface OutlierPoint {
  orderId: string;
  index: number;
  value: number;
  zScore: number;
  isOutlier: boolean;
  category: string;
}

export interface RegressionForecastResult {
  slope: number;
  intercept: number;
  rSquared: number;
  series: {
    month: string;
    actual: number | null;
    trend: number;
    movingAvg3: number | null;
    p10: number | null;
    p50: number | null;
    p90: number | null;
  }[];
  projectedTotal: number;
}

export function npMean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

export function npStd(arr: number[], ddof = 0): number {
  if (arr.length <= ddof) return 0;
  const mean = npMean(arr);
  const variance = arr.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (arr.length - ddof);
  return Math.sqrt(variance);
}

export function npPercentile(arr: number[], q: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const pos = (q / 100) * (sorted.length - 1);
  const lower = Math.floor(pos);
  const upper = Math.ceil(pos);
  if (lower === upper) return sorted[lower];
  const weight = pos - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

export function npMedian(arr: number[]): number {
  return npPercentile(arr, 50);
}

export function npZScores(arr: number[]): number[] {
  const mean = npMean(arr);
  const std = npStd(arr, 0);
  if (std === 0) return arr.map(() => 0);
  return arr.map((v) => Number(((v - mean) / std).toFixed(3)));
}

export function npPearsonCorr(x: number[], y: number[]): number {
  const n = Math.min(x.length, y.length);
  if (n < 2) return 0;
  const mx = npMean(x.slice(0, n));
  const my = npMean(y.slice(0, n));
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  return denom === 0 ? 0 : Number((num / denom).toFixed(3));
}

export function npCorrcoefMatrix(
  rows: CleanSalesRow[],
  columns: { key: keyof CleanSalesRow; label: string }[]
): { labels: string[]; matrix: number[][] } {
  const vectors = columns.map((c) => rows.map((r) => Number(r[c.key]) || 0));
  const matrix = vectors.map((vx, i) =>
    vectors.map((vy, j) => (i === j ? 1.0 : npPearsonCorr(vx, vy)))
  );
  return {
    labels: columns.map((c) => c.label),
    matrix,
  };
}

export function npHistogram(arr: number[], binCount = 8): HistogramBin[] {
  if (arr.length === 0) return [];
  const min = Math.min(...arr);
  const max = Math.max(...arr);
  const span = max - min || 1;
  const step = span / binCount;

  const bins: HistogramBin[] = Array.from({ length: binCount }, (_, idx) => {
    const rangeStart = min + idx * step;
    const rangeEnd = min + (idx + 1) * step;
    const fmt = (n: number) =>
      Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(1)}k` : n.toFixed(0);
    return {
      label: `${fmt(rangeStart)}–${fmt(rangeEnd)}`,
      rangeStart: Number(rangeStart.toFixed(2)),
      rangeEnd: Number(rangeEnd.toFixed(2)),
      count: 0,
    };
  });

  for (const val of arr) {
    const rawIdx = Math.floor((val - min) / step);
    const idx = Math.min(binCount - 1, Math.max(0, rawIdx));
    bins[idx].count += 1;
  }
  return bins;
}

export function npMovingAverage(arr: number[], windowSize = 3): (number | null)[] {
  return arr.map((_, idx) => {
    if (idx < windowSize - 1) return null;
    const slice = arr.slice(idx - windowSize + 1, idx + 1);
    return Number(npMean(slice).toFixed(2));
  });
}

export function npPolyfitLinear(x: number[], y: number[]): { slope: number; intercept: number; rSquared: number } {
  const n = Math.min(x.length, y.length);
  if (n < 2) return { slope: 0, intercept: y[0] ?? 0, rSquared: 0 };

  const mx = npMean(x.slice(0, n));
  const my = npMean(y.slice(0, n));
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const intercept = my - slope * mx;

  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const pred = slope * x[i] + intercept;
    ssRes += (y[i] - pred) ** 2;
    ssTot += (y[i] - my) ** 2;
  }
  const rSquared = ssTot === 0 ? 1 : Math.max(0, 1 - ssRes / ssTot);

  return {
    slope: Number(slope.toFixed(2)),
    intercept: Number(intercept.toFixed(2)),
    rSquared: Number(rSquared.toFixed(3)),
  };
}

export function computeColumnSummary(rows: CleanSalesRow[], col: keyof CleanSalesRow, label: string): ColumnSummaryStats {
  const arr = rows.map((r) => Number(r[col])).filter(Number.isFinite);
  if (arr.length === 0) {
    return { column: label, count: 0, mean: 0, median: 0, std: 0, min: 0, p25: 0, p75: 0, p95: 0, max: 0, skewness: 0 };
  }
  const mean = npMean(arr);
  const std = npStd(arr, 0);
  const skew =
    std > 0
      ? arr.reduce((acc, v) => acc + ((v - mean) / std) ** 3, 0) / arr.length
      : 0;

  return {
    column: label,
    count: arr.length,
    mean: Number(mean.toFixed(2)),
    median: Number(npMedian(arr).toFixed(2)),
    std: Number(std.toFixed(2)),
    min: Number(Math.min(...arr).toFixed(2)),
    p25: Number(npPercentile(arr, 25).toFixed(2)),
    p75: Number(npPercentile(arr, 75).toFixed(2)),
    p95: Number(npPercentile(arr, 95).toFixed(2)),
    max: Number(Math.max(...arr).toFixed(2)),
    skewness: Number(skew.toFixed(2)),
  };
}

export function analyzeOutliers(
  rows: CleanSalesRow[],
  col: keyof CleanSalesRow,
  zThreshold: number
): {
  points: OutlierPoint[];
  outlierCount: number;
  rawMean: number;
  trimmedMean: number;
  rawStd: number;
  trimmedStd: number;
} {
  const values = rows.map((r) => Number(r[col]) || 0);
  const zScores = npZScores(values);
  const points: OutlierPoint[] = rows.map((r, i) => ({
    orderId: r.OrderID,
    index: i + 1,
    value: values[i],
    zScore: zScores[i],
    isOutlier: Math.abs(zScores[i]) > zThreshold,
    category: r.Category,
  }));

  const cleanVals = points.filter((p) => !p.isOutlier).map((p) => p.value);
  return {
    points,
    outlierCount: points.filter((p) => p.isOutlier).length,
    rawMean: Number(npMean(values).toFixed(2)),
    trimmedMean: Number(npMean(cleanVals.length ? cleanVals : values).toFixed(2)),
    rawStd: Number(npStd(values, 0).toFixed(2)),
    trimmedStd: Number(npStd(cleanVals.length ? cleanVals : values, 0).toFixed(2)),
  };
}

function deterministicGaussian(seed: number): () => number {
  let s = seed >>> 0;
  const nextU = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.max(1e-7, ((t ^ (t >>> 14)) >>> 0) / 4294967296);
  };
  return () => {
    const u1 = nextU();
    const u2 = nextU();
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  };
}

export function buildMonthlyForecast(
  rows: CleanSalesRow[],
  horizonMonths = 6,
  volatilityScale = 1.0
): RegressionForecastResult {
  const byMonth: Record<string, number> = {};
  for (const r of rows) {
    byMonth[r.MonthKey] = (byMonth[r.MonthKey] ?? 0) + r.NetRevenue;
  }

  const months = Object.keys(byMonth).sort();
  if (months.length === 0) {
    return { slope: 0, intercept: 0, rSquared: 0, series: [], projectedTotal: 0 };
  }

  const y = months.map((m) => Number(byMonth[m].toFixed(2)));
  const x = months.map((_, idx) => idx);
  const { slope, intercept, rSquared } = npPolyfitLinear(x, y);
  const ma3 = npMovingAverage(y, 3);

  // Residual std for realistic Monte Carlo simulation spread
  const residuals = y.map((val, idx) => val - (slope * idx + intercept));
  const residualStd = Math.max(npStd(residuals, 0), npMean(y) * 0.08) * volatilityScale;

  const series: RegressionForecastResult['series'] = months.map((m, idx) => ({
    month: m,
    actual: y[idx],
    trend: Number((slope * idx + intercept).toFixed(2)),
    movingAvg3: ma3[idx],
    p10: null,
    p50: null,
    p90: null,
  }));

  // Anchor last actual point so forecast bands connect seamlessly
  const lastMonth = months[months.length - 1];
  const [lastYearStr, lastMonStr] = lastMonth.split('-');
  let curYear = Number(lastYearStr) || 2025;
  let curMon = Number(lastMonStr) || 12;

  const randn = deterministicGaussian(42077);
  const simCount = 400;
  let projectedTotal = 0;

  for (let step = 1; step <= horizonMonths; step++) {
    curMon += 1;
    if (curMon > 12) {
      curMon = 1;
      curYear += 1;
    }
    const label = `${curYear}-${String(curMon).padStart(2, '0')}`;
    const xPos = months.length - 1 + step;
    const baseTrend = Math.max(0, slope * xPos + intercept);

    const draws: number[] = [];
    const horizonSpread = Math.sqrt(1 + step * 0.22);
    for (let s = 0; s < simCount; s++) {
      draws.push(Math.max(0, baseTrend + randn() * residualStd * horizonSpread));
    }

    const p10 = Number(npPercentile(draws, 10).toFixed(2));
    const p50 = Number(npPercentile(draws, 50).toFixed(2));
    const p90 = Number(npPercentile(draws, 90).toFixed(2));
    projectedTotal += p50;

    series.push({
      month: label,
      actual: null,
      trend: Number(baseTrend.toFixed(2)),
      movingAvg3: null,
      p10,
      p50,
      p90,
    });
  }

  return {
    slope,
    intercept,
    rSquared,
    series,
    projectedTotal: Number(projectedTotal.toFixed(2)),
  };
}

export function generatePythonNumpyScript(params: {
  datasetName: string;
  selectedColumn: string;
  zThreshold: number;
  horizonMonths: number;
  volatilityScale: number;
}): string {
  return `import numpy as np
import pandas as pd

# 1. Load cleaned Excel workbook exported from Meridian BI
df = pd.read_excel("${params.datasetName.replace(/\.xlsx$/i, '')}_Improved.xlsx", sheet_name="Clean_Data")

# 2. Vectorized NumPy array statistics for ${params.selectedColumn}
values = df["${params.selectedColumn}"].to_numpy(dtype=np.float64)
mean_val = np.mean(values)
std_val = np.std(values, ddof=0)
percentiles = np.percentile(values, [25, 50, 75, 95])

print(f"${params.selectedColumn} -> Mean: {mean_val:,.2f} | Median: {percentiles[1]:,.2f} | Std: {std_val:,.2f}")

# 3. Z-Score Anomaly Detection (threshold = ${params.zThreshold.toFixed(1)} sigma)
z_scores = (values - mean_val) / std_val
outlier_mask = np.abs(z_scores) > ${params.zThreshold.toFixed(1)}
clean_values = values[~outlier_mask]
print(f"Flagged outliers: {np.sum(outlier_mask)} | Trimmed Mean: {np.mean(clean_values):,.2f}")

# 4. Feature Correlation Matrix (np.corrcoef)
feature_cols = ["Quantity", "UnitPrice", "DiscountPct", "NetRevenue", "GrossProfit", "MarginPct"]
corr_matrix = np.corrcoef(df[feature_cols].to_numpy(dtype=np.float64), rowvar=False)

# 5. Monthly OLS Regression (np.polyfit) & Monte Carlo Revenue Forecast
monthly_rev = df.groupby("MonthKey")["NetRevenue"].sum().sort_index().to_numpy()
x = np.arange(len(monthly_rev))
slope, intercept = np.polyfit(x, monthly_rev, deg=1)
trend = np.polyval([slope, intercept], x)
resid_std = np.std(monthly_rev - trend) * ${params.volatilityScale.toFixed(2)}

rng = np.random.default_rng(42)
future_x = np.arange(len(monthly_rev), len(monthly_rev) + ${params.horizonMonths})
base_forecast = np.polyval([slope, intercept], future_x)
simulations = rng.normal(loc=base_forecast, scale=resid_std, size=(1000, ${params.horizonMonths}))
p10, p50, p90 = np.percentile(simulations, [10, 50, 90], axis=0)
print("Projected ${params.horizonMonths}-Month Median Total:", f"\${np.sum(p50):,.2f}")
`;
}
