import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FilterX,
  Loader2,
  Printer,
  Send,
  Sparkles,
} from 'lucide-react';
import { REGION_DIMENSIONS } from '../data/sampleDataset';
import { applyDashboardFilters, computeDaxMetrics } from '../engine/dataCleaner';
import { npMovingAverage } from '../engine/numpyEngine';
import type {
  CleanSalesRow,
  DashboardFilters,
  DataAuditReport,
  ThemeMode,
} from '../types/analytics';
import { formatCurrency, formatNumber, formatPercent } from '../utils/formatters';

interface PowerBIDashboardProps {
  rows: CleanSalesRow[];
  audit: DataAuditReport;
  isImproved: boolean;
  theme: ThemeMode;
  datasetName: string;
  onApplyAllImprovements: () => void;
  onResetToRaw: () => void;
  onOpenExcelAudit: () => void;
}

interface AiInsightsResponse {
  executiveSummary: string;
  keyTrends: string[];
  anomalies: string[];
  recommendations: string[];
}

interface AskChartResponse {
  title: string;
  answer: string;
  chartType: 'bar' | 'line' | 'area' | 'pie';
  groupBy: keyof CleanSalesRow;
  metric: 'NetRevenue' | 'GrossProfit' | 'GrossRevenue' | 'Quantity' | 'MarginPct';
  agg: 'SUM' | 'AVERAGE' | 'COUNT';
  topN: number;
  filterQuarter?: string;
  filterRegion?: string;
}

const DEFAULT_FILTERS: DashboardFilters = {
  region: 'ALL',
  category: 'ALL',
  channel: 'ALL',
  quarter: 'ALL',
};

const SERIES_COLORS_DARK = ['#f4f4f5', '#a1a1aa', '#38bdf8', '#34d399', '#818cf8'];
const SERIES_COLORS_LIGHT = ['#18181b', '#52525b', '#0284c7', '#059669', '#4f46e5'];

export function PowerBIDashboard({
  rows,
  audit,
  isImproved,
  theme,
  datasetName,
  onApplyAllImprovements,
  onResetToRaw,
  onOpenExcelAudit,
}: PowerBIDashboardProps) {
  const [filters, setFilters] = React.useState<DashboardFilters>(DEFAULT_FILTERS);
  const [trendChartType, setTrendChartType] = React.useState<'combo' | 'area' | 'line'>('combo');
  const [topN, setTopN] = React.useState<number>(5);
  const [copiedDaxId, setCopiedDaxId] = React.useState<string | null>(null);

  // AI Q&A state
  const [askQuestion, setAskQuestion] = React.useState('');
  const [askLoading, setAskLoading] = React.useState(false);
  const [askError, setAskError] = React.useState<string | null>(null);
  const [askResult, setAskResult] = React.useState<AskChartResponse | null>(null);

  // AI Insights state
  const [insightsLoading, setInsightsLoading] = React.useState(false);
  const [insightsError, setInsightsError] = React.useState<string | null>(null);
  const [insights, setInsights] = React.useState<AiInsightsResponse | null>(null);

  const isDark = theme === 'dark';
  const palette = isDark ? SERIES_COLORS_DARK : SERIES_COLORS_LIGHT;
  const axisTickColor = isDark ? '#a1a1aa' : '#64748b';
  const gridStroke = isDark ? 'rgba(255,255,255,0.07)' : '#e2e8f0';
  const tooltipStyle = {
    backgroundColor: isDark ? '#111215' : '#ffffff',
    borderColor: isDark ? 'rgba(255,255,255,0.14)' : '#cbd5e1',
    color: isDark ? '#fafafa' : '#09090b',
    borderRadius: '10px',
    fontSize: '12px',
  };

  const uniqueRegions = React.useMemo(() => Array.from(new Set(rows.map((r) => r.Region))).sort(), [rows]);
  const uniqueCategories = React.useMemo(() => Array.from(new Set(rows.map((r) => r.Category))).sort(), [rows]);
  const uniqueChannels = React.useMemo(() => Array.from(new Set(rows.map((r) => r.Channel))).sort(), [rows]);

  const safeFilters: DashboardFilters = {
    region: filters.region !== 'ALL' && !uniqueRegions.includes(filters.region) ? 'ALL' : filters.region,
    category: filters.category !== 'ALL' && !uniqueCategories.includes(filters.category) ? 'ALL' : filters.category,
    channel: filters.channel !== 'ALL' && !uniqueChannels.includes(filters.channel) ? 'ALL' : filters.channel,
    quarter: filters.quarter,
  };

  const hasActiveFilter =
    safeFilters.region !== 'ALL' ||
    safeFilters.category !== 'ALL' ||
    safeFilters.channel !== 'ALL' ||
    safeFilters.quarter !== 'ALL';

  const filteredRows = React.useMemo(() => applyDashboardFilters(rows, safeFilters), [rows, safeFilters]);
  const metrics = React.useMemo(() => computeDaxMetrics(filteredRows), [filteredRows]);

  const monthlySeries = React.useMemo(() => {
    const map: Record<string, { month: string; netRevenue: number; grossProfit: number; orders: number }> = {};
    for (const r of filteredRows) {
      if (!map[r.MonthKey]) {
        map[r.MonthKey] = { month: r.MonthKey, netRevenue: 0, grossProfit: 0, orders: 0 };
      }
      map[r.MonthKey].netRevenue += r.NetRevenue;
      map[r.MonthKey].grossProfit += r.GrossProfit;
      map[r.MonthKey].orders += 1;
    }
    const sorted = Object.values(map).sort((a, b) => a.month.localeCompare(b.month));
    const ma3 = npMovingAverage(sorted.map((d) => d.netRevenue), 3);
    return sorted.map((d, idx) => ({
      ...d,
      netRevenue: Math.round(d.netRevenue),
      grossProfit: Math.round(d.grossProfit),
      ma3: ma3[idx] !== null ? Math.round(ma3[idx]!) : null,
    }));
  }, [filteredRows]);

  const categorySeries = React.useMemo(() => {
    const map: Record<string, { category: string; netRevenue: number; grossProfit: number; orders: number }> = {};
    for (const r of filteredRows) {
      if (!map[r.Category]) {
        map[r.Category] = { category: r.Category, netRevenue: 0, grossProfit: 0, orders: 0 };
      }
      map[r.Category].netRevenue += r.NetRevenue;
      map[r.Category].grossProfit += r.GrossProfit;
      map[r.Category].orders += 1;
    }
    return Object.values(map)
      .map((item) => ({
        ...item,
        netRevenue: Math.round(item.netRevenue),
        marginPct: item.netRevenue > 0 ? Number(((item.grossProfit / item.netRevenue) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.netRevenue - a.netRevenue)
      .slice(0, topN);
  }, [filteredRows, topN]);

  const regionalMatrix = React.useMemo(() => {
    const map: Record<string, { region: string; orders: number; units: number; netRevenue: number; grossProfit: number }> = {};
    for (const r of filteredRows) {
      if (!map[r.Region]) {
        map[r.Region] = { region: r.Region, orders: 0, units: 0, netRevenue: 0, grossProfit: 0 };
      }
      map[r.Region].orders += 1;
      map[r.Region].units += r.Quantity;
      map[r.Region].netRevenue += r.NetRevenue;
      map[r.Region].grossProfit += r.GrossProfit;
    }
    const list = Object.values(map)
      .map((item) => {
        const dim = REGION_DIMENSIONS.find((d) => d.Region === item.region);
        const quota = dim?.AnnualQuota ?? null;
        return {
          ...item,
          marginPct: item.netRevenue > 0 ? (item.grossProfit / item.netRevenue) * 100 : 0,
          quotaPct: quota ? (item.netRevenue / quota) * 100 : null,
          lead: dim?.TerritoryLead ?? 'Unmapped',
        };
      })
      .sort((a, b) => b.netRevenue - a.netRevenue);
    const maxRev = Math.max(...list.map((x) => x.netRevenue), 1);
    return list.map((x) => ({ ...x, barPct: Math.max(4, Math.round((x.netRevenue / maxRev) * 100)) }));
  }, [filteredRows]);

  const channelMix = React.useMemo(() => {
    const map: Record<string, { channel: string; netRevenue: number; orders: number }> = {};
    for (const r of filteredRows) {
      if (!map[r.Channel]) map[r.Channel] = { channel: r.Channel, netRevenue: 0, orders: 0 };
      map[r.Channel].netRevenue += r.NetRevenue;
      map[r.Channel].orders += 1;
    }
    const total = Math.max(metrics.totalNetRevenue, 1);
    return Object.values(map)
      .map((c) => ({ ...c, sharePct: Number(((c.netRevenue / total) * 100).toFixed(1)) }))
      .sort((a, b) => b.netRevenue - a.netRevenue);
  }, [filteredRows, metrics.totalNetRevenue]);

  // Compute data for Natural-Language Q&A chart
  const askChartData = React.useMemo(() => {
    if (!askResult) return [];
    const subset = rows.filter((r) => {
      if (askResult.filterQuarter && askResult.filterQuarter !== 'ALL' && r.Quarter !== askResult.filterQuarter) return false;
      if (askResult.filterRegion && askResult.filterRegion !== 'ALL' && r.Region.toLowerCase() !== askResult.filterRegion.toLowerCase()) return false;
      return true;
    });
    const buckets: Record<string, number[]> = {};
    const validGroupKeys: (keyof CleanSalesRow)[] = ['Region', 'Category', 'Channel', 'Quarter', 'MonthKey', 'Product', 'SalesRep'];
    const groupKey = validGroupKeys.includes(askResult.groupBy) ? askResult.groupBy : 'Region';
    const validMetrics: AskChartResponse['metric'][] = ['NetRevenue', 'GrossProfit', 'GrossRevenue', 'Quantity', 'MarginPct'];
    const metricKey = validMetrics.includes(askResult.metric) ? askResult.metric : 'NetRevenue';

    for (const r of subset) {
      const k = String(r[groupKey] ?? 'Other');
      if (!buckets[k]) buckets[k] = [];
      buckets[k].push(Number(r[metricKey]) || 0);
    }

    return Object.entries(buckets)
      .map(([name, vals]) => {
        let value = 0;
        if (askResult.agg === 'COUNT') value = vals.length;
        else if (askResult.agg === 'AVERAGE') value = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
        else value = vals.reduce((a, b) => a + b, 0);
        return { name, value: Number(value.toFixed(2)) };
      })
      .sort((a, b) => (groupKey === 'MonthKey' || groupKey === 'Quarter' ? a.name.localeCompare(b.name) : b.value - a.value))
      .slice(0, Math.max(3, Math.min(12, askResult.topN || 8)));
  }, [askResult, rows]);

  const handleAskData = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!askQuestion.trim()) return;
    setAskLoading(true);
    setAskError(null);
    try {
      const res = await fetch('/api/ai/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: askQuestion,
          summaryContext: {
            regions: uniqueRegions,
            categories: uniqueCategories,
            channels: uniqueChannels,
            metrics,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to answer question');
      setAskResult(data as AskChartResponse);
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'Unable to process AI question');
    } finally {
      setAskLoading(false);
    }
  };

  const handleGenerateInsights = async () => {
    setInsightsLoading(true);
    setInsightsError(null);
    try {
      const res = await fetch('/api/ai/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          datasetName,
          summaryContext: {
            metrics,
            audit: {
              rawRowCount: audit.rawRowCount,
              outputRowCount: audit.outputRowCount,
              totalIssuesDetected: audit.totalIssuesDetected,
              totalIssuesResolved: audit.totalIssuesResolved,
              revenueDelta: audit.revenueDelta,
            },
            topRegions: regionalMatrix.slice(0, 4),
            topCategories: categorySeries.slice(0, 5),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate AI insights');
      setInsights(data as AiInsightsResponse);
    } catch (err) {
      setInsightsError(err instanceof Error ? err.message : 'AI Insights generation failed');
    } finally {
      setInsightsLoading(false);
    }
  };

  const daxMeasures = React.useMemo(
    () => [
      {
        id: 'net-rev',
        name: 'Total Net Revenue',
        value: formatCurrency(metrics.totalNetRevenue),
        dax: 'Total Net Revenue = SUMX(Sales, Sales[Quantity] * Sales[UnitPrice] * (1 - Sales[DiscountPct]))',
      },
      {
        id: 'margin-pct',
        name: 'Gross Margin %',
        value: formatPercent(metrics.grossMarginPct),
        dax: 'Gross Margin % = DIVIDE([Gross Profit], [Total Net Revenue], 0)',
      },
      {
        id: 'aov',
        name: 'Average Order Value',
        value: formatCurrency(metrics.avgOrderValue),
        dax: 'Avg Order Value = DIVIDE([Total Net Revenue], DISTINCTCOUNT(Sales[OrderID]), 0)',
      },
      {
        id: 'mom-growth',
        name: 'Latest Month-over-Month %',
        value: metrics.momGrowthPct !== null ? `${metrics.momGrowthPct >= 0 ? '+' : ''}${metrics.momGrowthPct}%` : '—',
        dax: 'Revenue MoM % = VAR PrevM = CALCULATE([Total Net Revenue], DATEADD(Calendar[Date], -1, MONTH)) RETURN DIVIDE([Total Net Revenue] - PrevM, PrevM)',
      },
    ],
    [metrics]
  );

  const handleCopyDax = (id: string, formula: string) => {
    navigator.clipboard?.writeText(formula).catch(() => {});
    setCopiedDaxId(id);
    window.setTimeout(() => setCopiedDaxId((cur) => (cur === id ? null : cur)), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Excel Data Improvement Status Banner */}
      <section
        aria-label="Excel Data Quality Status"
        className={`rounded-2xl border px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
          audit.remainingIssues > 0
            ? 'bg-amber-50/90 dark:bg-amber-500/[0.08] border-amber-300 dark:border-amber-500/30'
            : 'obsidian-panel'
        }`}
      >
        <div className="flex items-start gap-3">
          {audit.remainingIssues > 0 ? (
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          )}
          <div>
            <div className="text-sm font-semibold text-zinc-950 dark:text-white">
              {audit.remainingIssues > 0
                ? `Raw Excel workbook active — ${audit.remainingIssues} data quality issues distorting dashboard KPIs`
                : `Improved Excel workbook active — ${audit.totalIssuesResolved} of ${audit.totalIssuesDetected} anomalies resolved`}
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
              {audit.remainingIssues > 0
                ? 'Duplicate orders, text currency strings, fuzzy city typos, Excel #N/A errors, and 10x price outliers are inflating totals.'
                : `Clean dataset normalized from ${audit.rawRowCount} raw rows to ${audit.outputRowCount} unique validated orders (${audit.dataHealthPct.toFixed(1)}% cell validity).`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {audit.remainingIssues > 0 ? (
            <>
              <button
                type="button"
                onClick={onOpenExcelAudit}
                className="px-3.5 py-2 rounded-full text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-white dark:bg-white/[0.06] border border-zinc-300 dark:border-white/[0.14] hover:bg-zinc-100 dark:hover:bg-white/[0.12] transition-colors whitespace-nowrap"
              >
                Inspect Issues
              </button>
              <button
                type="button"
                onClick={onApplyAllImprovements}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Improve Excel Data
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onResetToRaw}
                className="px-3.5 py-2 rounded-full text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/[0.12] hover:bg-zinc-200 dark:hover:bg-white/[0.12] transition-colors whitespace-nowrap"
              >
                Compare Raw Data
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/[0.12] hover:bg-zinc-200 dark:hover:bg-white/[0.12] transition-colors whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / PDF
              </button>
              <button
                type="button"
                onClick={onOpenExcelAudit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap"
              >
                Open Cleaner
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </section>

      {/* Natural-Language Q&A ("Ask Your Data") + AI Insights Trigger */}
      <section aria-label="Ask Your Data" className="obsidian-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <form onSubmit={handleAskData} className="flex-1 flex items-center gap-2.5">
            <label htmlFor="nl-qa-input" className="sr-only">
              Ask a natural-language question about your spreadsheet
            </label>
            <input
              id="nl-qa-input"
              type="text"
              value={askQuestion}
              onChange={(e) => setAskQuestion(e.target.value)}
              placeholder='Ask your data — e.g. "Show total revenue by region for Q4" or "Top 5 products by gross profit"'
              className="flex-1 h-10 px-4 rounded-full text-xs bg-zinc-50 dark:bg-black/40 border border-zinc-300 dark:border-white/[0.14] text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:border-zinc-500 dark:focus:border-white/40"
            />
            <button
              type="submit"
              disabled={askLoading}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-xs font-semibold bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {askLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Ask AI
            </button>
          </form>

          <button
            type="button"
            onClick={handleGenerateInsights}
            disabled={insightsLoading}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full text-xs font-medium text-zinc-800 dark:text-zinc-100 bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/[0.12] hover:bg-zinc-200 dark:hover:bg-white/[0.12] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            {insightsLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Generate AI Executive Summary
          </button>
        </div>

        {askError && (
          <div role="alert" className="px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
            {askError}
          </div>
        )}

        {askResult && askChartData.length > 0 && (
          <div className="pt-4 border-t border-zinc-200 dark:border-white/[0.08] space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">{askResult.title}</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{askResult.answer}</p>
              </div>
              <button
                type="button"
                onClick={() => setAskResult(null)}
                className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
              >
                Dismiss
              </button>
            </div>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                {askResult.chartType === 'pie' ? (
                  <PieChart>
                    <Pie data={askChartData} dataKey="value" nameKey="name" outerRadius={80} isAnimationActive={false}>
                      {askChartData.map((_, i) => (
                        <Cell key={i} fill={palette[i % palette.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                  </PieChart>
                ) : (
                  <BarChart data={askChartData} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} axisLine={false} width={60} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="value" fill={palette[0]} radius={[4, 4, 0, 0]} maxBarSize={38} isAnimationActive={false} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {insightsError && (
          <div role="alert" className="px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
            {insightsError}
          </div>
        )}

        {insights && (
          <div className="pt-4 border-t border-zinc-200 dark:border-white/[0.08] space-y-4">
            <p className="text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed">{insights.executiveSummary}</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <div className="font-semibold text-zinc-950 dark:text-white mb-1.5">Key Trends</div>
                <ul className="space-y-1 text-zinc-600 dark:text-zinc-400 list-disc pl-4">
                  {insights.keyTrends.map((t, i) => <li key={i}>{t}</li>)}
                </ul>
              </div>
              <div>
                <div className="font-semibold text-zinc-950 dark:text-white mb-1.5">Anomalies</div>
                <ul className="space-y-1 text-zinc-600 dark:text-zinc-400 list-disc pl-4">
                  {insights.anomalies.map((a, i) => <li key={i}>{a}</li>)}
                </ul>
              </div>
              <div>
                <div className="font-semibold text-zinc-950 dark:text-white mb-1.5">Recommendations</div>
                <ul className="space-y-1 text-zinc-600 dark:text-zinc-400 list-disc pl-4">
                  {insights.recommendations.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Power BI Interactive Slicers */}
      <section aria-label="Power BI Slicers" className="obsidian-panel rounded-2xl p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label htmlFor="slicer-region" className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              Region Slicer
            </label>
            <select
              id="slicer-region"
              value={safeFilters.region}
              onChange={(e) => setFilters((f) => ({ ...f, region: e.target.value }))}
              className="w-full h-9 px-3 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-white/[0.14] rounded-lg text-zinc-950 dark:text-zinc-100"
            >
              <option value="ALL">All Regions ({uniqueRegions.length})</option>
              {uniqueRegions.map((reg) => <option key={reg} value={reg}>{reg}</option>)}
            </select>
          </div>

          <div>
            <label htmlFor="slicer-category" className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              Category Slicer
            </label>
            <select
              id="slicer-category"
              value={safeFilters.category}
              onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
              className="w-full h-9 px-3 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-white/[0.14] rounded-lg text-zinc-950 dark:text-zinc-100"
            >
              <option value="ALL">All Categories ({uniqueCategories.length})</option>
              {uniqueCategories.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
            </select>
          </div>

          <div>
            <label htmlFor="slicer-channel" className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              Sales Channel
            </label>
            <select
              id="slicer-channel"
              value={safeFilters.channel}
              onChange={(e) => setFilters((f) => ({ ...f, channel: e.target.value }))}
              className="w-full h-9 px-3 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-white/[0.14] rounded-lg text-zinc-950 dark:text-zinc-100"
            >
              <option value="ALL">All Channels ({uniqueChannels.length})</option>
              {uniqueChannels.map((ch) => <option key={ch} value={ch}>{ch}</option>)}
            </select>
          </div>

          <div>
            <label htmlFor="slicer-quarter" className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              Fiscal Quarter
            </label>
            <select
              id="slicer-quarter"
              value={safeFilters.quarter}
              onChange={(e) => setFilters((f) => ({ ...f, quarter: e.target.value }))}
              className="w-full h-9 px-3 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-white/[0.14] rounded-lg text-zinc-950 dark:text-zinc-100"
            >
              <option value="ALL">Full Year (Q1–Q4)</option>
              <option value="Q1">Q1 (Jan–Mar)</option>
              <option value="Q2">Q2 (Apr–Jun)</option>
              <option value="Q3">Q3 (Jul–Sep)</option>
              <option value="Q4">Q4 (Oct–Dec)</option>
            </select>
          </div>

          <div>
            <label htmlFor="slicer-topn" className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              Top-N Categories
            </label>
            <select
              id="slicer-topn"
              value={topN}
              onChange={(e) => setTopN(Number(e.target.value))}
              className="w-full h-9 px-3 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-white/[0.14] rounded-lg text-zinc-950 dark:text-zinc-100"
            >
              <option value={3}>Top 3</option>
              <option value={5}>Top 5 (All)</option>
            </select>
          </div>

          <div className="flex items-center justify-between lg:justify-end gap-2.5 h-9">
            <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
              {filteredRows.length} / {rows.length} rows
            </span>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_FILTERS)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium text-zinc-900 dark:text-white bg-zinc-200 dark:bg-white/[0.12] hover:bg-zinc-300 dark:hover:bg-white/[0.2] whitespace-nowrap"
              >
                <FilterX className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>
      </section>

      {filteredRows.length === 0 ? (
        <section className="obsidian-panel rounded-2xl p-12 text-center">
          <h2 className="text-base font-semibold text-zinc-950 dark:text-white">No orders match the current slicer combination</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Reset one or more slicers to restore the executive dashboard metrics.
          </p>
          <button
            type="button"
            onClick={() => setFilters(DEFAULT_FILTERS)}
            className="mt-4 px-5 py-2 rounded-full text-xs font-semibold bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
          >
            Reset All Filters
          </button>
        </section>
      ) : (
        <>
          {/* 4-Column Executive KPI Strip */}
          <section
            aria-label="Executive KPIs"
            className="obsidian-panel rounded-2xl grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-white/[0.08]"
          >
            <div className="p-5">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total Net Revenue</div>
              <div className="text-2xl font-bold text-zinc-950 dark:text-white mt-1.5 tabular-nums font-mono">
                {formatCurrency(metrics.totalNetRevenue)}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-2 tabular-nums">
                Gross {formatCurrency(metrics.totalGrossRevenue, true)} · Avg discount {formatPercent(metrics.avgDiscountPct)}
              </div>
            </div>

            <div className="p-5">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Gross Profit & Margin</div>
              <div className="text-2xl font-bold text-zinc-950 dark:text-white mt-1.5 tabular-nums font-mono">
                {formatCurrency(metrics.totalGrossProfit)}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-2 tabular-nums">
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">{formatPercent(metrics.grossMarginPct)} margin</span>
                <span aria-hidden="true"> · </span>
                <span>COGS {formatCurrency(metrics.totalCogs, true)}</span>
              </div>
            </div>

            <div className="p-5">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Orders & Avg Deal Size</div>
              <div className="text-2xl font-bold text-zinc-950 dark:text-white mt-1.5 tabular-nums font-mono">
                {formatCurrency(metrics.avgOrderValue)}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-2 tabular-nums">
                {formatNumber(metrics.orderCount)} orders · {formatNumber(metrics.totalUnits)} units sold
              </div>
            </div>

            <div className="p-5">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Excel Data Health</div>
              <div className={`text-2xl font-bold mt-1.5 tabular-nums font-mono ${audit.remainingIssues === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {audit.dataHealthPct.toFixed(1)}%
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-2 tabular-nums">
                {audit.remainingIssues === 0
                  ? `${audit.totalIssuesResolved} issues fixed · Clean model`
                  : `${audit.remainingIssues} unresolved issues`}
              </div>
            </div>
          </section>

          {/* Primary Charts Row */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <section className="xl:col-span-7 obsidian-panel rounded-2xl p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <div>
                  <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                    Monthly Net Revenue & Gross Profit Trend
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Includes 3-month rolling average computed via NumPy convolution
                  </p>
                </div>
                <div className="inline-flex items-center p-0.5 rounded-lg bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/[0.08] self-start">
                  {(['combo', 'area', 'line'] as const).map((ct) => (
                    <button
                      key={ct}
                      type="button"
                      onClick={() => setTrendChartType(ct)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium capitalize transition-colors ${
                        trendChartType === ct
                          ? 'bg-white dark:bg-white text-zinc-950'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                      }`}
                    >
                      {ct}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {trendChartType === 'area' ? (
                    <AreaChart data={monthlySeries} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} />
                      <YAxis tickFormatter={(v) => formatCurrency(Number(v), true)} tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} axisLine={false} width={62} />
                      <Tooltip formatter={(val, name) => [formatCurrency(Number(val)), String(name)]} contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                      <Area type="monotone" dataKey="netRevenue" name="Net Revenue" stroke={palette[0]} fill={palette[0]} fillOpacity={0.18} isAnimationActive={false} />
                      <Area type="monotone" dataKey="grossProfit" name="Gross Profit" stroke={palette[2]} fill={palette[2]} fillOpacity={0.22} isAnimationActive={false} />
                    </AreaChart>
                  ) : trendChartType === 'line' ? (
                    <LineChart data={monthlySeries} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} />
                      <YAxis tickFormatter={(v) => formatCurrency(Number(v), true)} tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} axisLine={false} width={62} />
                      <Tooltip formatter={(val, name) => [formatCurrency(Number(val)), String(name)]} contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                      <Line type="monotone" dataKey="netRevenue" name="Net Revenue" stroke={palette[0]} strokeWidth={2.2} dot={{ r: 3 }} isAnimationActive={false} />
                      <Line type="monotone" dataKey="grossProfit" name="Gross Profit" stroke={palette[2]} strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={false} />
                    </LineChart>
                  ) : (
                    <ComposedChart data={monthlySeries} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} />
                      <YAxis tickFormatter={(v) => formatCurrency(Number(v), true)} tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} axisLine={false} width={62} />
                      <Tooltip formatter={(val, name) => [formatCurrency(Number(val)), String(name)]} contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                      <Bar dataKey="netRevenue" name="Net Revenue" fill={isDark ? '#e4e4e7' : '#18181b'} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                      <Bar dataKey="grossProfit" name="Gross Profit" fill={isDark ? '#52525b' : '#94a3b8'} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                      <Line type="monotone" dataKey="ma3" name="3M Moving Avg" stroke="#38bdf8" strokeWidth={2.2} dot={{ r: 3, fill: '#38bdf8' }} connectNulls isAnimationActive={false} />
                    </ComposedChart>
                  )}
                </ResponsiveContainer>
              </div>
            </section>

            <section className="xl:col-span-5 obsidian-panel rounded-2xl p-6">
              <div className="flex items-baseline justify-between gap-2 mb-5">
                <div>
                  <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                    Revenue by Product Category
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Click any bar to cross-filter · Showing Top {topN}
                  </p>
                </div>
                {safeFilters.category !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, category: 'ALL' }))}
                    className="text-xs font-medium text-zinc-900 dark:text-white underline whitespace-nowrap"
                  >
                    Clear category
                  </button>
                )}
              </div>

              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categorySeries} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                    <XAxis type="number" tickFormatter={(v) => formatCurrency(Number(v), true)} tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} />
                    <YAxis type="category" dataKey="category" width={146} tick={{ fontSize: 11, fill: isDark ? '#d4d4d8' : '#334155' }} tickLine={false} axisLine={false} />
                    <Tooltip formatter={(val) => [formatCurrency(Number(val)), 'Net Revenue']} contentStyle={tooltipStyle} />
                    <Bar
                      dataKey="netRevenue"
                      radius={[0, 4, 4, 0]}
                      maxBarSize={26}
                      isAnimationActive={false}
                      className="cursor-pointer"
                      onClick={(_data, index) => {
                        const clicked = categorySeries[index]?.category;
                        if (!clicked) return;
                        setFilters((f) => ({ ...f, category: f.category === clicked ? 'ALL' : clicked }));
                      }}
                    >
                      {categorySeries.map((entry, idx) => (
                        <Cell
                          key={entry.category}
                          fill={
                            safeFilters.category === 'ALL' || safeFilters.category === entry.category
                              ? palette[idx % palette.length]
                              : isDark
                                ? '#27272a'
                                : '#cbd5e1'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Regional Matrix + Channel Mix */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <section className="xl:col-span-8 obsidian-panel rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-zinc-200 dark:border-white/[0.08] flex items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-zinc-950 dark:text-white">Regional Performance Matrix</h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Click any territory row to cross-filter · {isImproved ? 'Canonical 4 territories' : 'Raw uncleaned labels visible'}
                  </p>
                </div>
                {safeFilters.region !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, region: 'ALL' }))}
                    className="text-xs font-medium text-zinc-900 dark:text-white underline whitespace-nowrap"
                  >
                    Show all regions
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-white/[0.02] text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      <th className="py-2.5 px-6">Region</th>
                      <th className="py-2.5 px-4 text-right">Orders</th>
                      <th className="py-2.5 px-4 text-right">Net Revenue</th>
                      <th className="py-2.5 px-4 w-36">Relative Share</th>
                      <th className="py-2.5 px-4 text-right">Margin %</th>
                      <th className="py-2.5 px-6 text-right">Quota Attain.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/60 dark:divide-white/[0.06] text-sm">
                    {regionalMatrix.map((row) => {
                      const active = safeFilters.region === row.region;
                      return (
                        <tr key={row.region} className={`transition-colors ${active ? 'bg-zinc-100 dark:bg-white/[0.08]' : 'hover:bg-zinc-50 dark:hover:bg-white/[0.03]'}`}>
                          <td className="py-3 px-6 font-medium text-zinc-950 dark:text-white">
                            <button
                              type="button"
                              onClick={() => setFilters((f) => ({ ...f, region: f.region === row.region ? 'ALL' : row.region }))}
                              className="text-left hover:underline"
                            >
                              {row.region}
                            </button>
                            <div className="text-xs font-normal text-zinc-500 dark:text-zinc-400">{row.lead}</div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs text-zinc-700 dark:text-zinc-300 tabular-nums">
                            {formatNumber(row.orders)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-zinc-950 dark:text-white tabular-nums">
                            {formatCurrency(row.netRevenue)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="h-1.5 w-full bg-zinc-200 dark:bg-white/[0.08] rounded-full overflow-hidden">
                              <div className="h-full bg-zinc-900 dark:bg-white rounded-full" style={{ width: `${row.barPct}%` }} />
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs text-zinc-700 dark:text-zinc-300 tabular-nums">
                            {formatPercent(row.marginPct)}
                          </td>
                          <td className="py-3 px-6 text-right font-mono text-xs tabular-nums">
                            {row.quotaPct !== null ? (
                              <span className={row.quotaPct >= 100 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-zinc-600 dark:text-zinc-300'}>
                                {formatPercent(row.quotaPct)}
                              </span>
                            ) : (
                              <span className="text-amber-600 dark:text-amber-400">Unmapped</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-white/[0.03] text-xs font-semibold text-zinc-950 dark:text-white">
                      <td className="py-2.5 px-6">Total</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatNumber(metrics.orderCount)}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatCurrency(metrics.totalNetRevenue)}</td>
                      <td className="py-2.5 px-4" />
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatPercent(metrics.grossMarginPct)}</td>
                      <td className="py-2.5 px-6 text-right font-mono text-zinc-500">—</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>

            <section className="xl:col-span-4 obsidian-panel rounded-2xl p-6 flex flex-col justify-between">
              <div>
                <h2 className="text-base font-semibold text-zinc-950 dark:text-white">Sales Channel Mix</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Revenue contribution by distribution channel</p>

                <div className="mt-5 space-y-4">
                  {channelMix.map((ch, idx) => (
                    <div key={ch.channel}>
                      <div className="flex items-baseline justify-between text-xs">
                        <button
                          type="button"
                          onClick={() => setFilters((f) => ({ ...f, channel: f.channel === ch.channel ? 'ALL' : ch.channel }))}
                          className={`font-medium text-left hover:underline ${
                            safeFilters.channel === ch.channel ? 'text-zinc-950 dark:text-white underline' : 'text-zinc-700 dark:text-zinc-200'
                          }`}
                        >
                          {ch.channel}
                        </button>
                        <span className="font-mono font-semibold text-zinc-950 dark:text-white tabular-nums">
                          {formatCurrency(ch.netRevenue, true)} · {ch.sharePct}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full bg-zinc-200 dark:bg-white/[0.08] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.min(100, ch.sharePct)}%`, backgroundColor: palette[idx % palette.length] }}
                        />
                      </div>
                      <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {formatNumber(ch.orders)} orders
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-zinc-200 dark:border-white/[0.08] text-xs text-zinc-500 dark:text-zinc-400">
                Top performing category: <span className="font-semibold text-zinc-950 dark:text-white">{metrics.topCategory}</span>
              </div>
            </section>
          </div>

          {/* Live Power BI DAX Measures */}
          <section aria-label="Power BI DAX Measures" className="obsidian-panel rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-white/[0.08]">
              <h2 className="text-base font-semibold text-zinc-950 dark:text-white">Power BI DAX Measures (Live Slicer Context)</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Production DAX formulas evaluated live against your active slicer selection
              </p>
            </div>
            <div className="divide-y divide-zinc-200 dark:divide-white/[0.07]">
              {daxMeasures.map((m) => (
                <div key={m.id} className="px-6 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-3">
                      <span className="text-xs font-semibold text-zinc-950 dark:text-white">{m.name}</span>
                      <span className="text-xs font-mono font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                        {m.value}
                      </span>
                    </div>
                    <code className="block text-[11px] font-mono text-zinc-500 dark:text-zinc-400 mt-1 break-all">
                      {m.dax}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyDax(m.id, m.dax)}
                    aria-label={`Copy DAX for ${m.name}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/[0.1] rounded-lg hover:bg-zinc-200 dark:hover:bg-white/[0.12] transition-colors shrink-0 self-start lg:self-center whitespace-nowrap"
                  >
                    {copiedDaxId === m.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedDaxId === m.id ? 'Copied' : 'Copy DAX'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
