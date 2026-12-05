import React from 'react';
import {
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  EyeOff,
  Redo2,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import type {
  CleaningConfig,
  CleaningLogEntry,
  CleaningRecipe,
  DataAuditReport,
  MissingStrategy,
} from '../types/analytics';
import { formatCurrency } from '../utils/formatters';

interface CleanStageProps {
  audit: DataAuditReport;
  cleaningConfig: CleaningConfig;
  changeLog: CleaningLogEntry[];
  recipes: CleaningRecipe[];
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onToggleRule: (key: keyof CleaningConfig) => void;
  onChangeMissingStrategy: (strategy: MissingStrategy) => void;
  onApplyAll: () => void;
  onResetRaw: () => void;
  onSaveRecipe: (name: string) => void;
  onApplyRecipe: (recipe: CleaningRecipe) => void;
  onDeleteRecipe: (id: string) => void;
  onProceedToFormulas: () => void;
}

export function CleanStage({
  audit,
  cleaningConfig,
  changeLog,
  recipes,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onToggleRule,
  onChangeMissingStrategy,
  onApplyAll,
  onResetRaw,
  onSaveRecipe,
  onApplyRecipe,
  onDeleteRecipe,
  onProceedToFormulas,
}: CleanStageProps) {
  const [recipeName, setRecipeName] = React.useState('');

  const handleSaveRecipeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = recipeName.trim();
    if (!trimmed) return;
    onSaveRecipe(trimmed);
    setRecipeName('');
  };

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <section className="obsidian-panel rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-zinc-950 dark:text-white">
            Auto-Clean Engine & Before/After Diff Preview
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
            {audit.totalIssuesResolved} of {audit.totalIssuesDetected} issues resolved · Output {audit.outputRowCount} rows · Net Revenue delta {audit.revenueDelta >= 0 ? '+' : ''}{formatCurrency(audit.revenueDelta)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo cleaning step"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium text-zinc-700 dark:text-zinc-200 border border-zinc-300 dark:border-white/[0.12] hover:bg-zinc-100 dark:hover:bg-white/[0.06] disabled:opacity-40 transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo cleaning step"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium text-zinc-700 dark:text-zinc-200 border border-zinc-300 dark:border-white/[0.12] hover:bg-zinc-100 dark:hover:bg-white/[0.06] disabled:opacity-40 transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
            Redo
          </button>
          <button
            type="button"
            onClick={onResetRaw}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium text-zinc-700 dark:text-zinc-200 border border-zinc-300 dark:border-white/[0.12] hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Raw State
          </button>
          <button
            type="button"
            onClick={onApplyAll}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Auto Clean All
          </button>
          <button
            type="button"
            onClick={onProceedToFormulas}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-zinc-100 dark:bg-white/[0.07] hover:bg-zinc-200 dark:hover:bg-white/[0.12] transition-colors whitespace-nowrap"
          >
            Formula Studio
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Cleaning Rules Matrix + Privacy & Strategy Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-8 obsidian-panel rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
              Transformation Pipeline ({audit.issuesByType.length} rules)
            </h3>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <label htmlFor="missing-strategy" className="text-xs text-zinc-500 dark:text-zinc-400">
                  Missing Value Fill:
                </label>
                <select
                  id="missing-strategy"
                  value={cleaningConfig.missingStrategy}
                  onChange={(e) => onChangeMissingStrategy(e.target.value as MissingStrategy)}
                  className="h-8 px-2.5 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-white/[0.14] text-zinc-900 dark:text-zinc-100"
                >
                  <option value="median">Category Median</option>
                  <option value="mean">Category Mean</option>
                  <option value="ffill">Forward Fill</option>
                  <option value="zero">Fill with 0</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={cleaningConfig.maskSensitiveData}
                  onChange={() => onToggleRule('maskSensitiveData')}
                  className="h-3.5 w-3.5 rounded accent-zinc-900 dark:accent-white"
                />
                <EyeOff className="w-3.5 h-3.5 text-zinc-400" />
                Mask PII (Email, Phone, Rep)
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-zinc-200/70 dark:divide-white/[0.07]">
            {audit.issuesByType.map((item) => {
              const enabled = Boolean(cleaningConfig[item.configKey]);
              return (
                <label
                  key={item.type}
                  className={`p-4 flex flex-col justify-between gap-2.5 cursor-pointer border-b border-zinc-200/60 dark:border-white/[0.06] transition-colors ${
                    enabled
                      ? 'hover:bg-zinc-50 dark:hover:bg-white/[0.025]'
                      : 'bg-amber-50/50 dark:bg-amber-500/[0.05] hover:bg-amber-50 dark:hover:bg-amber-500/[0.08]'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => onToggleRule(item.configKey)}
                      className="mt-0.5 h-4 w-4 rounded accent-zinc-900 dark:accent-white"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-950 dark:text-white">{item.label}</div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>
                  <div className="pl-6 flex items-center justify-between gap-2">
                    <code className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate" title={item.excelFormula}>
                      {item.excelFormula}
                    </code>
                    <span
                      className={`text-xs font-mono font-semibold tabular-nums whitespace-nowrap ${
                        item.detectedCount === 0
                          ? 'text-zinc-400'
                          : enabled
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {enabled ? `${item.resolvedCount} fixed` : `${item.detectedCount} open`}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>
        </section>

        {/* Saved Cleaning Recipes & Impact Summary */}
        <div className="xl:col-span-4 space-y-6">
          <section className="obsidian-panel rounded-2xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                Reusable Cleaning Recipes
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Save your active cleaning rules and reuse them on future Excel uploads in one click
              </p>
            </div>

            <form onSubmit={handleSaveRecipeSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={recipeName}
                onChange={(e) => setRecipeName(e.target.value)}
                placeholder="e.g., Monthly ERP Clean"
                aria-label="New cleaning recipe name"
                className="flex-1 min-w-0 h-9 px-3 text-xs rounded-lg bg-white dark:bg-black/40 border border-zinc-300 dark:border-white/[0.14] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-500 dark:focus:border-white/40"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-semibold bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                Save
              </button>
            </form>

            <div className="divide-y divide-zinc-200 dark:divide-white/[0.08]">
              {recipes.length === 0 ? (
                <div className="py-3 text-xs text-zinc-500 dark:text-zinc-400">
                  No custom recipes saved yet.
                </div>
              ) : (
                recipes.map((rec) => (
                  <div key={rec.id} className="py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white truncate">{rec.name}</div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Fill: {rec.config.missingStrategy} · PII mask: {rec.config.maskSensitiveData ? 'On' : 'Off'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onApplyRecipe(rec)}
                        className="px-2.5 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-white/[0.07] hover:bg-zinc-200 dark:hover:bg-white/[0.13]"
                      >
                        Apply
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRecipe(rec.id)}
                        aria-label={`Delete recipe ${rec.name}`}
                        className="p-1.5 text-zinc-400 hover:text-red-500 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="obsidian-panel rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
              Cleaning Impact Summary
            </h3>
            <dl className="divide-y divide-zinc-200 dark:divide-white/[0.08] text-xs">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-zinc-500 dark:text-zinc-400">Raw → Clean Rows</dt>
                <dd className="font-mono font-semibold text-zinc-900 dark:text-white tabular-nums">
                  {audit.rawRowCount} → {audit.outputRowCount}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-zinc-500 dark:text-zinc-400">Anomalies Fixed</dt>
                <dd className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {audit.totalIssuesResolved} / {audit.totalIssuesDetected}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-zinc-500 dark:text-zinc-400">Raw Health Score</dt>
                <dd className="font-mono text-zinc-700 dark:text-zinc-300 tabular-nums">
                  {audit.rawHealthPct.toFixed(1)}%
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-zinc-500 dark:text-zinc-400">Net Revenue Correction</dt>
                <dd className="font-mono font-semibold text-zinc-950 dark:text-white tabular-nums">
                  {audit.revenueDelta >= 0 ? '+' : ''}
                  {formatCurrency(audit.revenueDelta)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-zinc-500 dark:text-zinc-400">Active Cell Health</dt>
                <dd className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {audit.dataHealthPct.toFixed(1)}%
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>

      {/* Before / After Diff Preview & Change Log */}
      <section className="obsidian-panel rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-white/[0.08] flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
              Before / After Diff & Change Audit Log
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              {changeLog.length} cell & row transformations applied
            </p>
          </div>
          {changeLog.length > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Reversible via Undo
            </span>
          )}
        </div>

        {changeLog.length === 0 ? (
          <div className="p-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
            No transformations active. Click &quot;Auto Clean All&quot; or enable individual rules above to inspect the before/after diff.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-zinc-50 dark:bg-zinc-950/90 border-b border-zinc-200 dark:border-white/[0.08] text-zinc-500 dark:text-zinc-400 font-semibold">
                <tr>
                  <th className="py-2.5 px-6">Row</th>
                  <th className="py-2.5 px-4">Order ID</th>
                  <th className="py-2.5 px-4">Column</th>
                  <th className="py-2.5 px-4">Rule Applied</th>
                  <th className="py-2.5 px-4">Before (Raw)</th>
                  <th className="py-2.5 px-6">After (Clean)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/60 dark:divide-white/[0.05]">
                {changeLog.slice(0, 60).map((entry, idx) => (
                  <tr key={`${entry.rowIndex}-${entry.field}-${idx}`} className="hover:bg-zinc-50 dark:hover:bg-white/[0.02]">
                    <td className="py-2.5 px-6 font-mono text-zinc-500 tabular-nums">#{entry.rowIndex + 1}</td>
                    <td className="py-2.5 px-4 font-mono font-medium text-zinc-900 dark:text-zinc-200">{entry.orderId}</td>
                    <td className="py-2.5 px-4 font-mono text-zinc-600 dark:text-zinc-400">{entry.field}</td>
                    <td className="py-2.5 px-4 text-zinc-700 dark:text-zinc-300">{entry.rule}</td>
                    <td className="py-2.5 px-4 font-mono text-red-600 dark:text-red-400 line-through">{entry.before}</td>
                    <td className="py-2.5 px-6 font-mono font-semibold text-emerald-600 dark:text-emerald-400">{entry.after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
