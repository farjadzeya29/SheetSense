import React from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, Copy, Download } from 'lucide-react';
import {
  analyzeOutliers,
  buildMonthlyForecast,
  computeColumnSummary,
  generatePythonNumpyScript,
  npCorrcoefMatrix,
  npHistogram,
} from '../engine/numpyEngine';
import type { CleanSalesRow, ThemeMode } from '../types/analytics';
import { formatCurrency, formatNumber } from '../utils/formatters';

interface NumpyStudioProps {
  rows: CleanSalesRow[];
  datasetName: string;
  theme: ThemeMode;
}

type NumpyTab = 'distribution' | 'correlation' | 'outliers' | 'forecast';
type NumericColKey = 'NetRevenue' | 'GrossProfit' | 'UnitPrice' | 'Quantity' | 'MarginPct' | 'DiscountPct';

const NUMERIC_COLS: { key: NumericColKey; label: string }[] = [
  { key: 'NetRevenue', label: 'NetRevenue' },
  { key: 'GrossProfit', label: 'GrossProfit' },
  { key: 'UnitPrice', label: 'UnitPrice' },
  { key: 'Quantity', label: 'Quantity' },
  { key: 'MarginPct', label: 'MarginPct' },
  { key: 'DiscountPct', label: 'DiscountPct' },
];

export function NumpyStudio({ rows, datasetName, theme }: NumpyStudioProps) {
  const [activeTab, setActiveTab] = React.useState<NumpyTab>('distribution');
  const [selectedCol, setSelectedCol] = React.useState<NumericColKey>('NetRevenue');
  const [zThreshold, setZThreshold] = React.useState<number>(2.0);
  const [horizonMonths, setHorizonMonths] = React.useState<number>(6);
  const [volatilityScale, setVolatilityScale] = React.useState<number>(1.0);
  const [copiedCode, setCopiedCode] = React.useState(false);

  const isDark = theme === 'dark';
  const axisTickColor = isDark ? '#a1a1aa' : '#64748b';
  const gridStroke = isDark ? 'rgba(255,255,255,0.07)' : '#e2e8f0';
  const tooltipStyle = {
    backgroundColor: isDark ? '#111215' : '#ffffff',
    borderColor: isDark ? 'rgba(255,255,255,0.14)' : '#cbd5e1',
    color: isDark ? '#fafafa' : '#09090b',
    borderRadius: '10px',
    fontSize: '12px',
  };

  const summaryTable = React.useMemo(
    () => NUMERIC_COLS.slice(0, 5).map((c) => computeColumnSummary(rows, c.key, c.label)),
    [rows]
  );

  const histogramData = React.useMemo(() => {
    const vals = rows.map((r) => Number(r[selectedCol])).filter(Number.isFinite);
    return npHistogram(vals, 8);
  }, [rows, selectedCol]);

  const corrMatrix = React.useMemo(() => npCorrcoefMatrix(rows, NUMERIC_COLS), [rows]);
  const outlierAnalysis = React.useMemo(() => analyzeOutliers(rows, selectedCol, zThreshold), [rows, selectedCol, zThreshold]);
  const forecast = React.useMemo(() => buildMonthlyForecast(rows, horizonMonths, volatilityScale), [rows, horizonMonths, volatilityScale]);

  const pythonScript = React.useMemo(
    () =>
      generatePythonNumpyScript({
        datasetName,
        selectedColumn: selectedCol,
        zThreshold,
        horizonMonths,
        volatilityScale,
      }),
    [datasetName, selectedCol, zThreshold, horizonMonths, volatilityScale]
  );

  const handleCopyPython = () => {
    navigator.clipboard?.writeText(pythonScript).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleDownloadPython = () => {
    const blob = new Blob([pythonScript], { type: 'text/x-python;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sheetsense_numpy_analysis.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatStatVal = (col: string, val: number) => {
    if (col === 'NetRevenue' || col === 'GrossProfit' || col === 'UnitPrice') return formatCurrency(val);
    if (col === 'MarginPct') return `${val.toFixed(1)}%`;
    return formatNumber(val, 2);
  };

  const getCorrBg = (r: number) => {
    if (r >= 0.75) return 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950';
    if (r >= 0.35) return 'bg-sky-100 text-sky-950 dark:bg-sky-500/25 dark:text-sky-200';
    if (r > -0.35) return 'bg-zinc-100 text-zinc-700 dark:bg-white/[0.05] dark:text-zinc-300';
    if (r > -0.75) return 'bg-amber-100 text-amber-950 dark:bg-amber-500/20 dark:text-amber-200';
    return 'bg-red-600 text-white';
  };

  return (
    <div className="space-y-6">
      {/* Module Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div role="tablist" aria-label="NumPy Statistical Modules" className="inline-flex flex-wrap items-center p-1 bg-zinc-200/70 dark:bg-white/[0.06] border border-zinc-300/60 dark:border-white/[0.08] rounded-xl self-start">
          {(
            [
              { id: 'distribution', label: 'Descriptive Stats' },
              { id: 'correlation', label: 'Correlation Matrix' },
              { id: 'outliers', label: 'Z-Score Outliers' },
              { id: 'forecast', label: 'OLS & Monte Carlo' },
            ] as { id: NumpyTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                activeTab === t.id ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {(activeTab === 'distribution' || activeTab === 'outliers') && (
          <div className="flex items-center gap-2.5">
            <label htmlFor="numpy-feature-select" className="text-xs font-medium text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
              NumPy Array Feature
            </label>
            <select
              id="numpy-feature-select"
              value={selectedCol}
              onChange={(e) => setSelectedCol(e.target.value as NumericColKey)}
              className="h-9 px-3 text-xs font-mono bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-white/[0.14] rounded-lg text-zinc-950 dark:text-zinc-100"
            >
              {NUMERIC_COLS.slice(0, 5).map((c) => (
                <option key={c.key} value={c.key}>
                  np.array({c.label})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* TAB 1: DESCRIPTIVE STATS */}
      {activeTab === 'distribution' && (
        <div className="space-y-6">
          <section className="obsidian-panel rounded-2xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-5">
              <div>
                <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                  Vectorized Distribution — {selectedCol} (np.histogram)
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  8-bin frequency distribution over {rows.length} active workbook observations
                </p>
              </div>
              <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                dtype=float64 · shape=({rows.length},)
              </span>
            </div>

            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={histogramData} margin={{ top: 8, right: 16, left: 4, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(val) => [`${val} orders`, 'Frequency']} contentStyle={tooltipStyle} />
                  <Bar dataKey="count" name="Orders in Bin" fill={isDark ? '#f4f4f5' : '#18181b'} radius={[4, 4, 0, 0]} maxBarSize={52} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="obsidian-panel rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-white/[0.08]">
              <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                Multi-Feature NumPy Summary Matrix (np.mean · np.std · np.percentile)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-zinc-50 dark:bg-white/[0.02] border-b border-zinc-200 dark:border-white/[0.08] text-zinc-500 dark:text-zinc-400 font-semibold">
                    <th className="py-2.5 px-6">Feature</th>
                    <th className="py-2.5 px-4 text-right">Mean</th>
                    <th className="py-2.5 px-4 text-right">Median (P50)</th>
                    <th className="py-2.5 px-4 text-right">Std Dev</th>
                    <th className="py-2.5 px-4 text-right">P25</th>
                    <th className="py-2.5 px-4 text-right">P75</th>
                    <th className="py-2.5 px-4 text-right">P95</th>
                    <th className="py-2.5 px-6 text-right">Skewness</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/60 dark:divide-white/[0.06]">
                  {summaryTable.map((s) => (
                    <tr key={s.column} className={s.column === selectedCol ? 'bg-zinc-100/80 dark:bg-white/[0.07]' : 'hover:bg-zinc-50 dark:hover:bg-white/[0.03]'}>
                      <td className="py-2.5 px-6 font-mono font-semibold text-zinc-950 dark:text-white">{s.column}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-zinc-800 dark:text-zinc-200">{formatStatVal(s.column, s.mean)}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-zinc-800 dark:text-zinc-200">{formatStatVal(s.column, s.median)}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-300">{formatStatVal(s.column, s.std)}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-zinc-500 dark:text-zinc-400">{formatStatVal(s.column, s.p25)}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-zinc-500 dark:text-zinc-400">{formatStatVal(s.column, s.p75)}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-300">{formatStatVal(s.column, s.p95)}</td>
                      <td className="py-2.5 px-6 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-300">{s.skewness.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: CORRELATION MATRIX */}
      {activeTab === 'correlation' && (
        <section className="obsidian-panel rounded-2xl p-6">
          <div className="mb-5">
            <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
              Feature Correlation Matrix (np.corrcoef)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Pairwise Pearson correlation coefficients (r from -1.00 to +1.00) computed across all numeric workbook features
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr>
                  <th className="p-3 text-left font-medium text-zinc-500 dark:text-zinc-400">Feature</th>
                  {corrMatrix.labels.map((lbl) => (
                    <th key={lbl} className="p-3 text-center font-mono font-semibold text-zinc-700 dark:text-zinc-300">{lbl}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {corrMatrix.labels.map((rowLbl, rIdx) => (
                  <tr key={rowLbl}>
                    <td className="p-3 font-mono font-semibold text-zinc-900 dark:text-zinc-200 whitespace-nowrap">{rowLbl}</td>
                    {corrMatrix.matrix[rIdx].map((val, cIdx) => (
                      <td key={`${rIdx}-${cIdx}`} className="p-1.5">
                        <div className={`h-11 rounded-lg flex items-center justify-center font-mono font-semibold tabular-nums ${getCorrBg(val)}`}>
                          {val.toFixed(2)}
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: Z-SCORE OUTLIERS */}
      {activeTab === 'outliers' && (
        <section className="obsidian-panel rounded-2xl p-6 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                Z-Score Anomaly Detection — {selectedCol}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Vectorized standardization: z = (x - np.mean(x)) / np.std(x) · Flagging |z| &gt; {zThreshold.toFixed(1)}σ
              </p>
            </div>

            <div className="flex items-center gap-3">
              <label htmlFor="z-threshold-slider" className="text-xs font-medium text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                Z-Threshold: <span className="font-mono font-semibold text-zinc-950 dark:text-white">{zThreshold.toFixed(1)}σ</span>
              </label>
              <input
                id="z-threshold-slider"
                type="range"
                min={1.5}
                max={3.5}
                step={0.1}
                value={zThreshold}
                onChange={(e) => setZThreshold(Number(e.target.value))}
                className="w-40 accent-zinc-900 dark:accent-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-white/[0.08] border border-zinc-200 dark:border-white/[0.08] rounded-xl">
            <div className="p-4">
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Flagged Outliers (|z| &gt; {zThreshold.toFixed(1)})</div>
              <div data-testid="numpy-outlier-count" className="text-xl font-bold font-mono text-zinc-950 dark:text-white mt-1 tabular-nums">
                {outlierAnalysis.outlierCount} rows
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Sample Mean → Trimmed Mean</div>
              <div className="text-base font-bold font-mono text-zinc-950 dark:text-white mt-1 tabular-nums">
                {formatStatVal(selectedCol, outlierAnalysis.rawMean)} → {formatStatVal(selectedCol, outlierAnalysis.trimmedMean)}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Sample Std → Trimmed Std</div>
              <div className="text-base font-bold font-mono text-zinc-950 dark:text-white mt-1 tabular-nums">
                {formatStatVal(selectedCol, outlierAnalysis.rawStd)} → {formatStatVal(selectedCol, outlierAnalysis.trimmedStd)}
              </div>
            </div>
          </div>

          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 20, left: 4, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis type="number" dataKey="index" name="Row Index" tick={{ fontSize: 11, fill: axisTickColor }} />
                <YAxis type="number" dataKey="zScore" name="Z-Score" tick={{ fontSize: 11, fill: axisTickColor }} width={48} />
                <Tooltip cursor={{ strokeDasharray: '3 3' }} formatter={(val, name) => [String(val), String(name)]} contentStyle={tooltipStyle} />
                <ReferenceLine y={zThreshold} stroke="#ef4444" strokeDasharray="4 4" />
                <ReferenceLine y={-zThreshold} stroke="#ef4444" strokeDasharray="4 4" />
                <ReferenceLine y={0} stroke={axisTickColor} />
                <Scatter name="Observations" data={outlierAnalysis.points} isAnimationActive={false}>
                  {outlierAnalysis.points.map((pt) => (
                    <Cell key={pt.orderId + pt.index} fill={pt.isOutlier ? '#ef4444' : isDark ? '#f4f4f5' : '#18181b'} />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* TAB 4: OLS LINEAR REGRESSION & MONTE CARLO */}
      {activeTab === 'forecast' && (
        <section className="obsidian-panel rounded-2xl p-6 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                OLS Linear Regression & Monte Carlo Revenue Forecast
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                np.polyfit slope {formatCurrency(forecast.slope)}/mo · R² = {forecast.rSquared.toFixed(3)} · Projected {horizonMonths}M median: {formatCurrency(forecast.projectedTotal)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-5">
              <div className="flex items-center gap-2.5">
                <label htmlFor="horizon-slider" className="text-xs font-medium text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                  Horizon: <span className="font-mono font-semibold text-zinc-950 dark:text-white">{horizonMonths}m</span>
                </label>
                <input
                  id="horizon-slider"
                  type="range"
                  min={3}
                  max={12}
                  step={1}
                  value={horizonMonths}
                  onChange={(e) => setHorizonMonths(Number(e.target.value))}
                  className="w-28 accent-zinc-900 dark:accent-white"
                />
              </div>

              <div className="flex items-center gap-2.5">
                <label htmlFor="volatility-slider" className="text-xs font-medium text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                  Volatility: <span className="font-mono font-semibold text-zinc-950 dark:text-white">{volatilityScale.toFixed(1)}x</span>
                </label>
                <input
                  id="volatility-slider"
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  value={volatilityScale}
                  onChange={(e) => setVolatilityScale(Number(e.target.value))}
                  className="w-28 accent-zinc-900 dark:accent-white"
                />
              </div>
            </div>
          </div>

          <div className="h-[320px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={forecast.series.map((pt) => ({
                  ...pt,
                  confidenceBand: pt.p10 !== null && pt.p90 !== null ? [pt.p10, pt.p90] : null,
                }))}
                margin={{ top: 8, right: 16, left: 4, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCurrency(Number(v), true)} tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} axisLine={false} width={62} />
                <Tooltip
                  formatter={(val, name) => {
                    if (Array.isArray(val) && val.length === 2) {
                      return [`${formatCurrency(Number(val[0]))} – ${formatCurrency(Number(val[1]))}`, 'P10–P90 Band'];
                    }
                    return [formatCurrency(Number(val)), String(name)];
                  }}
                  contentStyle={tooltipStyle}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Area
                  type="monotone"
                  dataKey="confidenceBand"
                  name="P10–P90 Confidence Band"
                  stroke="#38bdf8"
                  strokeWidth={1}
                  fill="#38bdf8"
                  fillOpacity={0.2}
                  connectNulls
                  isAnimationActive={false}
                />
                <Bar dataKey="actual" name="Actual Monthly Revenue" fill={isDark ? '#e4e4e7' : '#18181b'} radius={[3, 3, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                <Line type="monotone" dataKey="trend" name="OLS Trendline (polyfit)" stroke={isDark ? '#a1a1aa' : '#52525b'} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="p50" name="Forecast Median (P50)" stroke="#38bdf8" strokeWidth={2.5} dot={{ r: 3, fill: '#38bdf8' }} connectNulls isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Synchronized Python / NumPy Script */}
      <section aria-label="Generated Python NumPy Script" className="obsidian-panel rounded-2xl overflow-hidden">
        <div className="px-6 py-3.5 border-b border-zinc-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
              Reproducible Python & NumPy Script
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Live-synced with {selectedCol}, Z-score ({zThreshold.toFixed(1)}σ), and horizon ({horizonMonths}m)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyPython}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/[0.12] rounded-full hover:bg-zinc-200 dark:hover:bg-white/[0.12] transition-colors whitespace-nowrap"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCode ? 'Copied' : 'Copy Python'}
            </button>
            <button
              type="button"
              onClick={handleDownloadPython}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download .py
            </button>
          </div>
        </div>
        <pre className="p-5 bg-[#07080a] text-zinc-200 font-mono text-xs leading-relaxed overflow-x-auto">
          <code>{pythonScript}</code>
        </pre>
      </section>
    </div>
  );
}
