import React from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react';
import type { DatasetProfileReport } from '../types/analytics';
import { formatNumber } from '../utils/formatters';

interface ProfileStageProps {
  profile: DatasetProfileReport;
  datasetName: string;
  onProceedToClean: () => void;
}

export function ProfileStage({ profile, datasetName, onProceedToClean }: ProfileStageProps) {
  const scoreMetrics = [
    { label: 'Completeness', value: profile.completenessScore, note: 'Non-blank cell coverage' },
    { label: 'Uniqueness', value: profile.uniquenessScore, note: `${profile.duplicateRows} duplicates · ${profile.junkRows} junk rows` },
    { label: 'Format Validity', value: profile.formatScore, note: 'Dates, currency & casing' },
    { label: 'Anomaly Safety', value: profile.anomalyScore, note: `${profile.errorCells} Excel error cells` },
  ];

  const scoreTone =
    profile.overallScore >= 85
      ? 'text-emerald-600 dark:text-emerald-400'
      : profile.overallScore >= 65
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-red-600 dark:text-red-400';

  return (
    <div className="space-y-6">
      {/* Data Health Score Summary */}
      <section className="obsidian-panel rounded-2xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-6">
            <div className="w-24 h-24 rounded-full border-4 border-zinc-200 dark:border-white/[0.12] flex flex-col items-center justify-center shrink-0">
              <span data-testid="profile-health-score" className={`text-2xl font-bold font-mono tabular-nums ${scoreTone}`}>
                {profile.overallScore}
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">/ 100</span>
            </div>
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                Pre-Cleaning Audit · {datasetName}
              </div>
              <h2 className="text-xl font-semibold text-zinc-950 dark:text-white mt-0.5">
                Raw Workbook Health & Column Diagnostics
              </h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 tabular-nums">
                {profile.rowCount} raw rows · {profile.columnCount} columns · {profile.duplicateRows} duplicate OrderIDs · {profile.junkRows} junk/subtotal rows · {profile.errorCells} Excel error tokens
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onProceedToClean}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap self-start lg:self-center"
          >
            Auto-Clean Workbook
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Breakdown Bars */}
        <div className="mt-6 pt-6 border-t border-zinc-200 dark:border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {scoreMetrics.map((m) => (
            <div key={m.label}>
              <div className="flex items-baseline justify-between text-xs">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">{m.label}</span>
                <span className="font-mono font-semibold text-zinc-950 dark:text-white tabular-nums">{m.value}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full rounded-full bg-zinc-200 dark:bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full bg-zinc-900 dark:bg-white transition-all"
                  style={{ width: `${m.value}%` }}
                />
              </div>
              <div className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">{m.note}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Per-Column Profiling Table */}
      <section className="obsidian-panel rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-white/[0.08]">
          <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
            Per-Column Schema & Anomaly Profile
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Inferred data types, missing rates, cardinality, numeric bounds, and detected anomalies before cleaning
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-white/[0.02] text-zinc-500 dark:text-zinc-400 font-semibold">
                <th className="py-3 px-6">Column</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4 text-right">Missing %</th>
                <th className="py-3 px-4 text-right">Unique</th>
                <th className="py-3 px-4 text-right">Min / Max / Mean</th>
                <th className="py-3 px-4">Most Frequent</th>
                <th className="py-3 px-6">Detected Issues</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/70 dark:divide-white/[0.06]">
              {profile.columns.map((col) => (
                <tr key={col.name} className="hover:bg-zinc-50 dark:hover:bg-white/[0.025]">
                  <td className="py-3 px-6 font-mono font-semibold text-zinc-950 dark:text-white whitespace-nowrap">
                    {col.name}
                  </td>
                  <td className="py-3 px-4 font-mono text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                    {col.inferredType}
                  </td>
                  <td className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${col.missingPct > 0 ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-zinc-600 dark:text-zinc-400'}`}>
                    {col.missingPct.toFixed(1)}%
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                    {formatNumber(col.uniqueCount)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                    {col.min !== null && col.max !== null && col.mean !== null
                      ? `${formatNumber(col.min)} / ${formatNumber(col.max)} / ${formatNumber(col.mean, 1)}`
                      : '—'}
                  </td>
                  <td className="py-3 px-4 text-zinc-700 dark:text-zinc-300 max-w-[180px] truncate" title={col.topValue}>
                    {col.topValue}
                  </td>
                  <td className="py-3 px-6 whitespace-nowrap">
                    {col.flags.length === 0 ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Clean
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        {col.flags.join(' · ')}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
