import React from 'react';
import { AlertCircle, Check, Copy, Database, Download, Play } from 'lucide-react';
import { SQL_QUERY_PRESETS, buildSqlDatabase, executeSqlQuery } from '../engine/sqlEngine';
import type { CleanSalesRow, RawSalesRow } from '../types/analytics';
import { formatNumber } from '../utils/formatters';

interface SqlLabProps {
  cleanRows: CleanSalesRow[];
  rawRows: RawSalesRow[];
}

const SCHEMA_TABLES = [
  {
    name: 'sales_clean',
    description: 'Cleaned & derived Excel rows',
    columns: [
      'OrderID', 'OrderDate', 'MonthKey', 'Quarter', 'Region', 'Category',
      'Product', 'Channel', 'SalesRep', 'Quantity', 'UnitPrice', 'UnitCost',
      'DiscountPct', 'GrossRevenue', 'NetRevenue', 'COGS', 'GrossProfit', 'MarginPct',
    ],
  },
  {
    name: 'sales_raw',
    description: 'Original raw Excel rows (uncleaned)',
    columns: [
      'RowIndex', 'OrderID', 'OrderDate', 'Region', 'Category', 'Product',
      'Channel', 'SalesRep', 'Quantity', 'UnitPrice', 'UnitCost', 'DiscountPct',
    ],
  },
  {
    name: 'products',
    description: 'Product catalog & target margins',
    columns: ['Product', 'Category', 'ListPrice', 'StandardCost', 'TargetMarginPct'],
  },
  {
    name: 'regions',
    description: 'Territory leads & annual quotas',
    columns: ['Region', 'TerritoryLead', 'AnnualQuota', 'CurrencyZone'],
  },
];

export function SqlLab({ cleanRows, rawRows }: SqlLabProps) {
  const [query, setQuery] = React.useState(SQL_QUERY_PRESETS[0].query);
  const [executedQuery, setExecutedQuery] = React.useState(SQL_QUERY_PRESETS[0].query);
  const [activePresetId, setActivePresetId] = React.useState<string | null>(SQL_QUERY_PRESETS[0].id);
  const [copiedSql, setCopiedSql] = React.useState(false);

  const db = React.useMemo(() => buildSqlDatabase(cleanRows, rawRows), [cleanRows, rawRows]);
  const result = React.useMemo(() => executeSqlQuery(executedQuery, db), [executedQuery, db]);

  const handleRun = () => setExecutedQuery(query);

  const handleSelectPreset = (presetId: string, presetQuery: string) => {
    setActivePresetId(presetId);
    setQuery(presetQuery);
    setExecutedQuery(presetQuery);
  };

  const handleCopySql = () => {
    navigator.clipboard?.writeText(query).catch(() => {});
    setCopiedSql(true);
    window.setTimeout(() => setCopiedSql(false), 1800);
  };

  const handleExportCsv = () => {
    if (result.columns.length === 0 || result.rows.length === 0) return;
    const escapeCsv = (val: string | number | null) => {
      const s = val === null || val === undefined ? '' : String(val);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      result.columns.map(escapeCsv).join(','),
      ...result.rows.map((r) => result.columns.map((c) => escapeCsv(r[c])).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sheetsense_sql_results.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatCell = (col: string, val: string | number | null) => {
    if (val === null || val === undefined || val === '') return 'NULL';
    if (typeof val === 'number') {
      if (/revenue|profit|quota|cogs|price|cost|ytd/i.test(col)) {
        return new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: 'USD',
          maximumFractionDigits: Number.isInteger(val) ? 0 : 2,
        }).format(val);
      }
      if (/pct|margin/i.test(col)) return `${val.toFixed(1)}%`;
      return formatNumber(val, Number.isInteger(val) ? 0 : 2);
    }
    return String(val);
  };

  const tableRowCounts: Record<string, number> = {
    sales_clean: db.sales_clean.length,
    sales_raw: db.sales_raw.length,
    products: db.products.length,
    regions: db.regions.length,
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <div className="xl:col-span-4 space-y-6">
        <section aria-label="SQL Query Templates" className="obsidian-panel rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-white/[0.08]">
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">Analytical SQL Library</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Click any query to run it live against your workbook
            </p>
          </div>
          <div className="divide-y divide-zinc-200 dark:divide-white/[0.07]">
            {SQL_QUERY_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id, preset.query)}
                className={`w-full text-left px-5 py-3 transition-colors hover:bg-zinc-50 dark:hover:bg-white/[0.04] ${
                  activePresetId === preset.id ? 'bg-zinc-100 dark:bg-white/[0.08]' : ''
                }`}
              >
                <div className="text-xs font-semibold text-zinc-950 dark:text-white">{preset.title}</div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">{preset.topic}</div>
              </button>
            ))}
          </div>
        </section>

        <section aria-label="Database Schema" className="obsidian-panel rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-white/[0.08] flex items-center gap-2">
            <Database className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">Workbook Schema</h2>
          </div>
          <div className="divide-y divide-zinc-200 dark:divide-white/[0.07]">
            {SCHEMA_TABLES.map((tbl) => (
              <div key={tbl.name} className="px-5 py-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-zinc-950 dark:text-white">{tbl.name}</span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {tableRowCounts[tbl.name]} rows
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">{tbl.description}</p>
                <div className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                  {tbl.columns.map((col, i) => (
                    <span key={col}>
                      {col}
                      {i < tbl.columns.length - 1 ? <span className="text-zinc-300 dark:text-zinc-600">,</span> : null}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="xl:col-span-8 space-y-6">
        <section aria-label="SQL Query Editor" className="obsidian-panel rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">SQL Query Editor</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Supports SELECT, JOIN, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, and Window Functions
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopySql}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/[0.12] rounded-full hover:bg-zinc-200 dark:hover:bg-white/[0.12] transition-colors whitespace-nowrap"
              >
                {copiedSql ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedSql ? 'Copied' : 'Copy SQL'}
              </button>
              <button
                type="button"
                onClick={handleRun}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                Run Query
              </button>
            </div>
          </div>

          <div className="p-4 bg-[#07080a]">
            <label htmlFor="sql-editor-textarea" className="sr-only">
              SQL Query Input
            </label>
            <textarea
              id="sql-editor-textarea"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActivePresetId(null);
              }}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleRun();
                }
              }}
              rows={9}
              spellCheck={false}
              className="w-full bg-transparent text-zinc-100 font-mono text-xs leading-relaxed resize-y focus:outline-none"
            />
          </div>
          <div className="px-5 py-2 bg-zinc-50 dark:bg-white/[0.02] border-t border-zinc-200 dark:border-white/[0.08] flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Press Ctrl+Enter (or Cmd+Enter) to execute</span>
            <span className="tabular-nums">
              {result.error ? 'Query error' : `${result.rowCount} rows returned · ${result.executionMs} ms`}
            </span>
          </div>
        </section>

        <section aria-label="SQL Query Results" className="obsidian-panel rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-white/[0.08] flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">Query Output</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                {result.error
                  ? 'Execution halted due to syntax or schema error'
                  : `${result.rowCount} rows · ${result.columns.length} columns`}
              </p>
            </div>

            {!result.error && result.rowCount > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/[0.12] rounded-full hover:bg-zinc-200 dark:hover:bg-white/[0.12] transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            )}
          </div>

          {result.error ? (
            <div role="alert" className="p-6 flex items-start gap-3 text-xs text-red-600 dark:text-red-300 bg-red-500/10">
              <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">SQL Execution Error</div>
                <p className="font-mono mt-1">{result.error}</p>
              </div>
            </div>
          ) : result.rows.length === 0 ? (
            <div className="p-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Query executed successfully and returned 0 matching rows.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-zinc-50 dark:bg-[#141519] border-b border-zinc-200 dark:border-white/[0.08] text-zinc-500 dark:text-zinc-400">
                  <tr>
                    {result.columns.map((col) => {
                      const isNum = typeof result.rows[0]?.[col] === 'number';
                      return (
                        <th key={col} className={`py-2.5 px-4 font-semibold whitespace-nowrap ${isNum ? 'text-right' : 'text-left'}`}>
                          {col}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/60 dark:divide-white/[0.06]">
                  {result.rows.slice(0, 100).map((row, idx) => (
                    <tr key={idx} className="hover:bg-zinc-50 dark:hover:bg-white/[0.03]">
                      {result.columns.map((col) => {
                        const val = row[col];
                        const isNum = typeof val === 'number';
                        return (
                          <td
                            key={col}
                            className={`py-2.5 px-4 whitespace-nowrap ${
                              isNum ? 'text-right font-mono tabular-nums text-zinc-950 dark:text-white' : 'text-zinc-700 dark:text-zinc-300'
                            }`}
                          >
                            {formatCell(col, val)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
