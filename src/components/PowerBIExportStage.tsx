import React from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  FileCode2,
  FileSpreadsheet,
  Layers,
} from 'lucide-react';
import {
  exportCleanCsv,
  exportPbidsFile,
  generatePowerQueryMScript,
} from '../engine/dataCleaner';
import type { CleanSalesRow, CleaningConfig } from '../types/analytics';

interface PowerBIExportStageProps {
  rows: CleanSalesRow[];
  cleaningConfig: CleaningConfig;
  datasetName: string;
  onExportWorkbook: () => void;
}

const DAX_STARTER_PACK = [
  {
    name: 'Total Net Revenue',
    code: 'Total Net Revenue = SUMX(Fact_Sales_Clean, Fact_Sales_Clean[Quantity] * Fact_Sales_Clean[UnitPrice] * (1 - Fact_Sales_Clean[DiscountPct]))',
  },
  {
    name: 'Gross Margin %',
    code: 'Gross Margin % = DIVIDE(SUM(Fact_Sales_Clean[GrossProfit]), [Total Net Revenue], 0)',
  },
  {
    name: 'YTD Revenue',
    code: 'YTD Revenue = TOTALYTD([Total Net Revenue], Dim_Date[Date])',
  },
  {
    name: 'Month-over-Month Growth %',
    code: 'MoM Revenue % = VAR PrevMonth = CALCULATE([Total Net Revenue], DATEADD(Dim_Date[Date], -1, MONTH)) RETURN DIVIDE([Total Net Revenue] - PrevMonth, PrevMonth)',
  },
  {
    name: 'Running Cumulative Total',
    code: 'Cumulative Revenue = CALCULATE([Total Net Revenue], FILTER(ALLSELECTED(Dim_Date[Date]), Dim_Date[Date] <= MAX(Dim_Date[Date])))',
  },
  {
    name: 'Product Category Rank',
    code: 'Category Rank = RANKX(ALLSELECTED(Dim_Products[Category]), [Total Net Revenue], , DESC, Dense)',
  },
];

export function PowerBIExportStage({
  rows,
  cleaningConfig,
  datasetName,
  onExportWorkbook,
}: PowerBIExportStageProps) {
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const mScript = React.useMemo(
    () => generatePowerQueryMScript(cleaningConfig, datasetName),
    [cleaningConfig, datasetName]
  );

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
  };

  return (
    <div className="space-y-6">
      {/* One-Click Export Bar */}
      <section className="obsidian-panel rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div>
          <h2 className="text-xl font-semibold text-zinc-950 dark:text-white">
            Power BI Integration & Multi-Format Export
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Export live-formula Excel workbooks (Fact_Sales_Clean, Dim_Date, and Executive_KPIs), clean CSVs, or a .pbids Power BI Desktop connection file.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onExportWorkbook}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Download Power BI .xlsx
          </button>
          <button
            type="button"
            onClick={() => exportCleanCsv(rows, `${datasetName}_Clean`)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/[0.12] hover:bg-zinc-200 dark:hover:bg-white/[0.11] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Clean .CSV
          </button>
          <button
            type="button"
            onClick={() => exportPbidsFile(datasetName)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/[0.12] hover:bg-zinc-200 dark:hover:bg-white/[0.11] transition-colors whitespace-nowrap"
          >
            <Database className="w-3.5 h-3.5" />
            Download .pbids
          </button>
        </div>
      </section>

      {/* Auto-Suggested Star Schema Blueprint */}
      <section className="obsidian-panel rounded-2xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <Layers className="w-4 h-4 text-zinc-600 dark:text-zinc-300" />
          <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
            Recommended Power BI Star Schema
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 text-xs">
          <div className="rounded-xl p-4 bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/[0.12]">
            <div className="font-mono font-semibold text-zinc-950 dark:text-white">Fact_Sales_Clean</div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Central Fact Table · {rows.length} rows</div>
            <ul className="mt-3 space-y-1 font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
              <li>PK OrderID</li>
              <li>FK OrderDate → Dim_Date</li>
              <li>FK Product → Dim_Products</li>
              <li>FK Region → Dim_Regions</li>
              <li>NetRevenue, GrossProfit, COGS</li>
            </ul>
          </div>

          <div className="rounded-xl p-4 bg-zinc-50 dark:bg-white/[0.03] border border-zinc-200 dark:border-white/[0.08]">
            <div className="font-mono font-semibold text-zinc-950 dark:text-white">Dim_Date</div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Auto-generated Calendar (1:*)</div>
            <ul className="mt-3 space-y-1 font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
              <li>PK Date (ISO YYYY-MM-DD)</li>
              <li>Year, MonthNum, MonthKey</li>
              <li>Fiscal Quarter (Q1–Q4)</li>
            </ul>
          </div>

          <div className="rounded-xl p-4 bg-zinc-50 dark:bg-white/[0.03] border border-zinc-200 dark:border-white/[0.08]">
            <div className="font-mono font-semibold text-zinc-950 dark:text-white">Dim_Products</div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Product Hierarchy (1:*)</div>
            <ul className="mt-3 space-y-1 font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
              <li>PK Product</li>
              <li>Category</li>
              <li>ListPrice, StandardCost</li>
              <li>TargetMarginPct</li>
            </ul>
          </div>

          <div className="rounded-xl p-4 bg-zinc-50 dark:bg-white/[0.03] border border-zinc-200 dark:border-white/[0.08]">
            <div className="font-mono font-semibold text-zinc-950 dark:text-white">Dim_Regions</div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Territory Targets (1:*)</div>
            <ul className="mt-3 space-y-1 font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
              <li>PK Region</li>
              <li>TerritoryLead</li>
              <li>AnnualQuota, CurrencyZone</li>
            </ul>
          </div>
        </div>
      </section>

      {/* Power Query (M) Script + DAX Starter Pack */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Power Query M Script */}
        <section className="xl:col-span-6 obsidian-panel rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 dark:border-white/[0.08] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileCode2 className="w-4 h-4 text-zinc-500 dark:text-zinc-300" />
              <div>
                <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                  Power Query (M) Cleaning Script
                </h3>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Reproduces your active SheetSense transformations inside Power BI Desktop
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => copyText('m-script', mScript)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-white/[0.07] hover:bg-zinc-200 dark:hover:bg-white/[0.12] whitespace-nowrap"
            >
              {copiedId === 'm-script' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedId === 'm-script' ? 'Copied' : 'Copy M'}
            </button>
          </div>
          <pre className="p-5 bg-zinc-950 text-zinc-200 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words overflow-y-auto max-h-[340px]">
            <code>{mScript}</code>
          </pre>
        </section>

        {/* DAX Starter Pack */}
        <section className="xl:col-span-6 obsidian-panel rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 dark:border-white/[0.08] flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                DAX Measures Starter Pack
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Paste directly into Power BI Desktop &gt; Modeling &gt; New Measure
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyText('all-dax', DAX_STARTER_PACK.map((d) => d.code).join('\n\n'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-white/[0.07] hover:bg-zinc-200 dark:hover:bg-white/[0.12] whitespace-nowrap"
            >
              {copiedId === 'all-dax' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              Copy All DAX
            </button>
          </div>

          <div className="divide-y divide-zinc-200 dark:divide-white/[0.07] max-h-[340px] overflow-y-auto">
            {DAX_STARTER_PACK.map((item) => (
              <div key={item.name} className="px-6 py-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-950 dark:text-white">{item.name}</div>
                  <code className="block text-[11px] font-mono text-zinc-600 dark:text-zinc-400 mt-1 break-all">
                    {item.code}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(item.name, item.code)}
                  aria-label={`Copy ${item.name} DAX`}
                  className="p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white shrink-0"
                >
                  {copiedId === item.name ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Step-by-step Open in Power BI Guide */}
      <section className="obsidian-panel rounded-2xl p-6">
        <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
          Step-by-Step: Open in Power BI Desktop
        </h3>
        <ol className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs text-zinc-600 dark:text-zinc-400">
          <li className="space-y-1">
            <div className="font-semibold text-zinc-950 dark:text-white">01. Download Package</div>
            <p>Click &quot;Download Power BI .xlsx&quot; and &quot;Download .pbids&quot; into the same local folder.</p>
          </li>
          <li className="space-y-1">
            <div className="font-semibold text-zinc-950 dark:text-white">02. Launch Power BI Desktop</div>
            <p>Double-click the `.pbids` file or open Power BI Desktop → Get Data → Excel Workbook.</p>
          </li>
          <li className="space-y-1">
            <div className="font-semibold text-zinc-950 dark:text-white">03. Load Star Schema</div>
            <p>Select `Fact_Sales_Clean` and `Dim_Date` sheets; Power BI auto-links `OrderDate` → `Date`.</p>
          </li>
          <li className="space-y-1">
            <div className="font-semibold text-zinc-950 dark:text-white">04. Paste M & DAX</div>
            <p>Optionally paste the M script into Advanced Editor for future refreshes and copy the DAX measures.</p>
          </li>
        </ol>
      </section>
    </div>
  );
}
