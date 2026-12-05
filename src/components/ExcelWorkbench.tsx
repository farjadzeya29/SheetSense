import React from 'react';
import {
  CheckCircle2,
  Download,
  Loader2,
  Play,
  Search,
  Sparkles,
  Table2,
  Wand2,
} from 'lucide-react';
import { buildPivotTable } from '../engine/dataCleaner';
import {
  EXCEL_COLUMNS,
  EXCEL_FORMULA_PRESETS,
  evaluateExcelFormula,
} from '../engine/excelFormulas';
import type {
  CleanSalesRow,
  PivotAgg,
  PivotDimension,
  PivotMetric,
  RawSalesRow,
} from '../types/analytics';
import { formatCurrency, formatNumber, formatPercent } from '../utils/formatters';

interface ExcelWorkbenchProps {
  rows: CleanSalesRow[];
  onUpdateRawCell: (rowIndex: number, field: keyof RawSalesRow, value: string | number) => void;
  onExportWorkbook: () => void;
}

type ExcelSubTab = 'formulas' | 'sheet' | 'pivot';

export function ExcelWorkbench({
  rows,
  onUpdateRawCell,
  onExportWorkbook,
}: ExcelWorkbenchProps) {
  const [subTab, setSubTab] = React.useState<ExcelSubTab>('formulas');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [flaggedOnly, setFlaggedOnly] = React.useState(false);
  const [selectedCell, setSelectedCell] = React.useState<{
    rowIdx: number;
    colLetter: string;
    colKey: keyof CleanSalesRow;
  }>({ rowIdx: 0, colLetter: 'H', colKey: 'UnitPrice' });
  const [editDraft, setEditDraft] = React.useState('');

  // Formula Lab + AI Copilot state
  const [formulaInput, setFormulaInput] = React.useState(EXCEL_FORMULA_PRESETS[0].formula);
  const [aiPrompt, setAiPrompt] = React.useState('');
  const [aiLoading, setAiLoading] = React.useState(false);
  const [aiResponse, setAiResponse] = React.useState<{ formula: string; explanation: string; tip: string } | null>(null);
  const [aiError, setAiError] = React.useState<string | null>(null);

  const formulaResult = React.useMemo(
    () => evaluateExcelFormula(formulaInput, rows),
    [formulaInput, rows]
  );

  // Pivot Table state
  const [pivotRowDim, setPivotRowDim] = React.useState<PivotDimension>('Region');
  const [pivotColDim, setPivotColDim] = React.useState<PivotDimension>('Quarter');
  const [pivotMetric, setPivotMetric] = React.useState<PivotMetric>('NetRevenue');
  const [pivotAgg, setPivotAgg] = React.useState<PivotAgg>('SUM');

  const pivotResult = React.useMemo(
    () => buildPivotTable(rows, pivotRowDim, pivotColDim, pivotMetric, pivotAgg),
    [rows, pivotRowDim, pivotColDim, pivotMetric, pivotAgg]
  );

  const visibleRows = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (flaggedOnly && r.flags.length === 0) return false;
      if (!q) return true;
      return (
        r.OrderID.toLowerCase().includes(q) ||
        r.Region.toLowerCase().includes(q) ||
        r.Category.toLowerCase().includes(q) ||
        r.Product.toLowerCase().includes(q) ||
        r.Channel.toLowerCase().includes(q)
      );
    });
  }, [rows, searchQuery, flaggedOnly]);

  const activeRow = visibleRows[selectedCell.rowIdx] ?? visibleRows[0];
  const activeColMeta = EXCEL_COLUMNS.find((c) => c.letter === selectedCell.colLetter) ?? EXCEL_COLUMNS[7];

  const isEditableField = (key: keyof CleanSalesRow): key is keyof RawSalesRow =>
    ['Region', 'Category', 'Product', 'Channel', 'Quantity', 'UnitPrice', 'UnitCost', 'DiscountPct'].includes(key);

  const selectedCellRawDisplay = React.useMemo(() => {
    if (!activeRow) return '';
    const v = activeRow[activeColMeta.key];
    return typeof v === 'number' || typeof v === 'string' ? String(v) : '';
  }, [activeRow, activeColMeta]);

  React.useEffect(() => {
    setEditDraft(selectedCellRawDisplay);
  }, [selectedCellRawDisplay]);

  const handleCommitCellEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRow || !isEditableField(activeColMeta.key)) return;
    const numericFields = ['Quantity', 'UnitPrice', 'UnitCost', 'DiscountPct'];
    const parsedVal = numericFields.includes(activeColMeta.key) ? Number(editDraft) : editDraft;
    if (numericFields.includes(activeColMeta.key) && Number.isNaN(parsedVal)) return;
    onUpdateRawCell(activeRow.rowIndex, activeColMeta.key, parsedVal);
  };

  const callAiFormula = async (mode: 'generate' | 'explain' | 'fix') => {
    if (mode === 'generate' && !aiPrompt.trim()) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/formula', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          prompt: aiPrompt,
          formula: formulaInput,
          columns: EXCEL_COLUMNS.map((c) => c.label),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI Formula request failed');
      setAiResponse(data);
      if ((mode === 'generate' || mode === 'fix') && data.formula) {
        setFormulaInput(data.formula);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach AI Formula Copilot');
    } finally {
      setAiLoading(false);
    }
  };

  const formatPivotValue = (val: number) => {
    if (pivotAgg === 'COUNT') return formatNumber(val);
    if (pivotMetric === 'Quantity') return formatNumber(val, pivotAgg === 'AVERAGE' ? 1 : 0);
    if (pivotMetric === 'MarginPct') return formatPercent(val);
    return formatCurrency(val);
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation & Export */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div role="tablist" aria-label="Formula Studio Modules" className="inline-flex items-center p-1 bg-zinc-200/70 dark:bg-white/[0.06] border border-zinc-300/60 dark:border-white/[0.08] rounded-xl self-start">
          {(
            [
              { id: 'formulas', label: 'Formula Lab & AI Copilot' },
              { id: 'sheet', label: 'Live Spreadsheet Grid' },
              { id: 'pivot', label: 'Pivot Table Builder' },
            ] as { id: ExcelSubTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={subTab === t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                subTab === t.id
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onExportWorkbook}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap self-start md:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          Export Live-Formula .xlsx
        </button>
      </div>

      {/* TAB 1: FORMULA LAB & AI COPILOT */}
      {subTab === 'formulas' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-7 space-y-6">
            {/* Formula Bar & Evaluator */}
            <section className="obsidian-panel rounded-2xl p-6 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                  Interactive Formula Studio (fx)
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Evaluate SUMIFS, XLOOKUP, INDEX/MATCH, COUNTIFS, VLOOKUP, IF, and STDEV.S directly against your active workbook
                </p>
              </div>

              <div>
                <label htmlFor="excel-formula-input" className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Formula Bar (A1 ranges like K2:K117 or column names like NetRevenue)
                </label>
                <div className="flex items-center gap-2">
                  <span className="h-10 px-3 inline-flex items-center font-mono text-sm font-semibold text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-white/[0.06] border border-zinc-300 dark:border-white/[0.12] rounded-lg">
                    fx
                  </span>
                  <input
                    id="excel-formula-input"
                    type="text"
                    value={formulaInput}
                    onChange={(e) => setFormulaInput(e.target.value)}
                    className="flex-1 h-10 px-3.5 text-xs font-mono bg-white dark:bg-black/40 border border-zinc-300 dark:border-white/[0.14] rounded-lg text-zinc-950 dark:text-white focus:outline-none focus:border-zinc-500 dark:focus:border-white/40"
                  />
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => callAiFormula('explain')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/[0.1] hover:bg-zinc-200 dark:hover:bg-white/[0.12] disabled:opacity-50"
                  >
                    <Sparkles className="w-3 h-3" />
                    Explain Formula (AI)
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => callAiFormula('fix')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/[0.1] hover:bg-zinc-200 dark:hover:bg-white/[0.12] disabled:opacity-50"
                  >
                    <Wand2 className="w-3 h-3" />
                    Fix Formula Error (AI)
                  </button>
                </div>
              </div>

              {/* Evaluated Result */}
              <div className="pt-4 border-t border-zinc-200 dark:border-white/[0.08]">
                <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Evaluated Output</div>
                {formulaResult.error ? (
                  <div className="mt-2 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300 font-mono">
                    {formulaResult.error}
                  </div>
                ) : (
                  <div className="mt-2 flex items-baseline justify-between gap-4 p-4 rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/[0.09]">
                    <span data-testid="excel-formula-result" className="text-2xl font-bold font-mono text-zinc-950 dark:text-white tabular-nums">
                      {formulaResult.formatted}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Live across {rows.length} rows
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* Plain-English -> Formula AI Generator */}
            <section className="obsidian-panel rounded-2xl p-6 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                  Plain English → Excel Formula (AI Copilot)
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Describe the calculation you want and SheetSense builds and evaluates a working Excel formula
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  callAiFormula('generate');
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder='e.g. "Average gross profit for Cloud Hardware orders in APAC"'
                  aria-label="Describe formula in plain English"
                  className="flex-1 h-10 px-4 rounded-full text-xs bg-zinc-50 dark:bg-black/40 border border-zinc-300 dark:border-white/[0.14] text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:border-zinc-500 dark:focus:border-white/40"
                />
                <button
                  type="submit"
                  disabled={aiLoading}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-xs font-semibold bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 disabled:opacity-50 whitespace-nowrap"
                >
                  {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  Generate Formula
                </button>
              </form>

              {aiError && (
                <div role="alert" className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
                  {aiError}
                </div>
              )}

              {aiResponse && (
                <div className="p-4 rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/[0.09] space-y-2 text-xs">
                  <code className="block font-mono text-sky-600 dark:text-sky-400 font-semibold break-all">
                    {aiResponse.formula}
                  </code>
                  <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">{aiResponse.explanation}</p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Tip: {aiResponse.tip}</p>
                </div>
              )}
            </section>
          </div>

          {/* Categorized Formula Library */}
          <section className="xl:col-span-5 obsidian-panel rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-white/[0.08]">
              <h2 className="text-base font-semibold text-zinc-950 dark:text-white">Formula Reference Library</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                One-click insert for Lookup, Conditional, Financial & Statistical formulas
              </p>
            </div>
            <div className="divide-y divide-zinc-200 dark:divide-white/[0.07]">
              {EXCEL_FORMULA_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setFormulaInput(preset.formula)}
                  className={`w-full text-left px-6 py-3.5 hover:bg-zinc-50 dark:hover:bg-white/[0.04] transition-colors flex items-start justify-between gap-3 ${
                    formulaInput === preset.formula ? 'bg-zinc-100/80 dark:bg-white/[0.07]' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-950 dark:text-white">
                      {preset.label}
                      <span className="font-normal text-zinc-500 dark:text-zinc-400"> · {preset.category}</span>
                    </div>
                    <code className="block text-[11px] font-mono text-sky-600 dark:text-sky-400 mt-1 truncate">
                      {preset.formula}
                    </code>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">{preset.explanation}</p>
                  </div>
                  <Play className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-1" />
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: LIVE SPREADSHEET GRID */}
      {subTab === 'sheet' && (
        <section aria-label="Excel Spreadsheet Grid" className="obsidian-panel rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-white/[0.02] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <form onSubmit={handleCommitCellEdit} className="flex items-center gap-2 flex-1 min-w-0">
              <div className="px-2.5 h-8 inline-flex items-center justify-center bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-white/[0.14] rounded font-mono text-xs font-semibold text-zinc-900 dark:text-white shrink-0 tabular-nums">
                {activeColMeta.letter}{(activeRow?.rowIndex ?? 1) + 1}
              </div>
              <span className="text-xs font-mono font-semibold text-zinc-400 select-none">fx</span>
              {isEditableField(activeColMeta.key) ? (
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <input
                    type="text"
                    aria-label={`Edit cell ${activeColMeta.letter}${(activeRow?.rowIndex ?? 1) + 1}`}
                    value={editDraft}
                    onChange={(e) => setEditDraft(e.target.value)}
                    className="flex-1 min-w-0 h-8 px-2.5 text-xs font-mono bg-white dark:bg-black/40 border border-zinc-300 dark:border-white/[0.14] rounded text-zinc-950 dark:text-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-3.5 h-8 text-xs font-semibold rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 whitespace-nowrap"
                  >
                    Apply Cell
                  </button>
                </div>
              ) : (
                <div className="flex-1 h-8 px-2.5 inline-flex items-center text-xs font-mono text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-white/[0.05] border border-zinc-200 dark:border-white/[0.08] rounded truncate">
                  {activeColMeta.key === 'NetRevenue'
                    ? `=G${(activeRow?.rowIndex ?? 1) + 1}*H${(activeRow?.rowIndex ?? 1) + 1}*(1-J${(activeRow?.rowIndex ?? 1) + 1})`
                    : selectedCellRawDisplay}
                </div>
              )}
            </form>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter rows..."
                  aria-label="Filter spreadsheet rows"
                  className="h-8 pl-8 pr-3 w-44 text-xs bg-white dark:bg-black/40 border border-zinc-300 dark:border-white/[0.14] rounded-lg text-zinc-950 dark:text-white focus:outline-none"
                />
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={flaggedOnly}
                  onChange={(e) => setFlaggedOnly(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-zinc-900 dark:accent-white"
                />
                Audited rows only
              </label>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-zinc-100 dark:bg-[#141519] text-zinc-600 dark:text-zinc-300 border-b border-zinc-300 dark:border-white/[0.1]">
                <tr>
                  <th className="py-2 px-2.5 text-center font-mono text-[11px] border-r border-zinc-200 dark:border-white/[0.08] w-10">#</th>
                  {EXCEL_COLUMNS.map((col) => (
                    <th
                      key={col.letter}
                      className={`py-2 px-3 font-semibold border-r border-zinc-200 dark:border-white/[0.08] whitespace-nowrap ${
                        col.numeric ? 'text-right' : 'text-left'
                      }`}
                    >
                      <span className="font-mono text-[10px] text-zinc-400 mr-1.5">{col.letter}</span>
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/70 dark:divide-white/[0.06]">
                {visibleRows.slice(0, 80).map((row, idx) => (
                  <tr key={`${row.OrderID}-${row.rowIndex}`} className="hover:bg-zinc-50 dark:hover:bg-white/[0.03]">
                    <td className="py-1.5 px-2.5 text-center font-mono text-[11px] text-zinc-400 bg-zinc-50 dark:bg-white/[0.02] border-r border-zinc-200 dark:border-white/[0.06] tabular-nums">
                      {row.rowIndex + 1}
                    </td>
                    {EXCEL_COLUMNS.map((col) => {
                      const val = row[col.key];
                      const flag = row.flags.find((f) => f.field === col.key);
                      const isSelected = selectedCell.rowIdx === idx && selectedCell.colLetter === col.letter;

                      let display = String(val ?? '');
                      if (col.key === 'UnitPrice' || col.key === 'UnitCost' || col.key === 'NetRevenue' || col.key === 'GrossProfit') {
                        display = formatCurrency(Number(val));
                      } else if (col.key === 'DiscountPct') {
                        display = `${(Number(val) * 100).toFixed(0)}%`;
                      } else if (col.key === 'MarginPct') {
                        display = formatPercent(Number(val));
                      }

                      const cellTone = flag
                        ? flag.resolved
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                        : 'text-zinc-800 dark:text-zinc-200';

                      return (
                        <td
                          key={col.letter}
                          className={`py-1.5 px-3 border-r border-zinc-200/50 dark:border-white/[0.05] whitespace-nowrap ${
                            col.numeric ? 'text-right font-mono tabular-nums' : ''
                          } ${cellTone} ${isSelected ? 'ring-2 ring-inset ring-zinc-900 dark:ring-white bg-zinc-100 dark:bg-white/[0.12]' : ''}`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedCell({ rowIdx: idx, colLetter: col.letter, colKey: col.key })}
                            className={`w-full ${col.numeric ? 'text-right' : 'text-left'} focus:outline-none`}
                          >
                            {display}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: DYNAMIC PIVOT TABLE BUILDER */}
      {subTab === 'pivot' && (
        <section className="obsidian-panel rounded-2xl overflow-hidden">
          <div className="p-6 border-b border-zinc-200 dark:border-white/[0.08] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Table2 className="w-4 h-4 text-zinc-600 dark:text-zinc-300" />
                <h2 className="text-base font-semibold text-zinc-950 dark:text-white">Dynamic Pivot Table</h2>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Cross-tabulate rows, columns, and aggregations dynamically across the active workbook
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label htmlFor="pivot-rows" className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">Rows</label>
                <select
                  id="pivot-rows"
                  value={pivotRowDim}
                  onChange={(e) => setPivotRowDim(e.target.value as PivotDimension)}
                  className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-white/[0.14] rounded-lg text-zinc-950 dark:text-zinc-100"
                >
                  <option value="Region">Region</option>
                  <option value="Category">Category</option>
                  <option value="Channel">Channel</option>
                  <option value="Quarter">Quarter</option>
                  <option value="SalesRep">SalesRep</option>
                </select>
              </div>
              <div>
                <label htmlFor="pivot-cols" className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">Columns</label>
                <select
                  id="pivot-cols"
                  value={pivotColDim}
                  onChange={(e) => setPivotColDim(e.target.value as PivotDimension)}
                  className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-white/[0.14] rounded-lg text-zinc-950 dark:text-zinc-100"
                >
                  <option value="Quarter">Quarter</option>
                  <option value="Channel">Channel</option>
                  <option value="Region">Region</option>
                  <option value="Category">Category</option>
                </select>
              </div>
              <div>
                <label htmlFor="pivot-metric" className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">Values</label>
                <select
                  id="pivot-metric"
                  value={pivotMetric}
                  onChange={(e) => setPivotMetric(e.target.value as PivotMetric)}
                  className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-white/[0.14] rounded-lg text-zinc-950 dark:text-zinc-100"
                >
                  <option value="NetRevenue">NetRevenue</option>
                  <option value="GrossProfit">GrossProfit</option>
                  <option value="GrossRevenue">GrossRevenue</option>
                  <option value="Quantity">Quantity</option>
                  <option value="MarginPct">MarginPct</option>
                </select>
              </div>
              <div>
                <label htmlFor="pivot-agg" className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">Summarize By</label>
                <select
                  id="pivot-agg"
                  value={pivotAgg}
                  onChange={(e) => setPivotAgg(e.target.value as PivotAgg)}
                  className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-white/[0.14] rounded-lg text-zinc-950 dark:text-zinc-100"
                >
                  <option value="SUM">SUM</option>
                  <option value="AVERAGE">AVERAGE</option>
                  <option value="COUNT">COUNT</option>
                  <option value="MAX">MAX</option>
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-zinc-50 dark:bg-white/[0.02] border-b border-zinc-200 dark:border-white/[0.08] text-zinc-500 dark:text-zinc-400 font-semibold">
                  <th className="py-3 px-6">{pivotRowDim} \ {pivotColDim}</th>
                  {pivotResult.colKeys.map((ck) => (
                    <th key={ck} className="py-3 px-4 text-right whitespace-nowrap">{ck}</th>
                  ))}
                  <th className="py-3 px-6 text-right bg-zinc-100/70 dark:bg-white/[0.04] whitespace-nowrap">Grand Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/60 dark:divide-white/[0.06]">
                {pivotResult.rowKeys.map((rk) => (
                  <tr key={rk} className="hover:bg-zinc-50 dark:hover:bg-white/[0.03]">
                    <td className="py-3 px-6 font-medium text-zinc-950 dark:text-white whitespace-nowrap">{rk}</td>
                    {pivotResult.colKeys.map((ck) => (
                      <td key={ck} className="py-3 px-4 text-right font-mono text-zinc-700 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                        {formatPivotValue(pivotResult.cells[rk][ck] ?? 0)}
                      </td>
                    ))}
                    <td className="py-3 px-6 text-right font-mono font-semibold text-zinc-950 dark:text-white bg-zinc-50 dark:bg-white/[0.03] tabular-nums whitespace-nowrap">
                      {formatPivotValue(pivotResult.rowTotals[rk])}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-zinc-300 dark:border-white/[0.12] bg-zinc-100/80 dark:bg-white/[0.05] font-semibold text-zinc-950 dark:text-white">
                  <td className="py-3 px-6">Grand Total</td>
                  {pivotResult.colKeys.map((ck) => (
                    <td key={ck} className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatPivotValue(pivotResult.colTotals[ck])}
                    </td>
                  ))}
                  <td className="py-3 px-6 text-right font-mono text-sky-600 dark:text-sky-400 tabular-nums whitespace-nowrap">
                    {formatPivotValue(pivotResult.grandTotal)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
