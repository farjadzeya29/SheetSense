import React from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardPaste,
  FileSpreadsheet,
  Layers,
  Link2,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Table2,
  UploadCloud,
} from 'lucide-react';
import type { DataAuditReport, ImportedSheetMeta, RawSalesRow } from '../types/analytics';

interface UploadStageProps {
  datasetName: string;
  sheetNames: string[];
  activeSheet: string;
  onSelectSheet: (sheetName: string) => void;
  rawRows: RawSalesRow[];
  activeSheetMeta: ImportedSheetMeta | null;
  audit: DataAuditReport;
  isCustomDataset: boolean;
  isUploading: boolean;
  uploadError: string | null;
  onUploadFile: (file: File) => void;
  onPasteData: (text: string) => void;
  onImportGoogleSheet: (url: string) => Promise<void>;
  onResetSample: () => void;
  onNextStage: () => void;
  onOpenDashboard: () => void;
}

const SAMPLE_PASTE_SNIPPET = `OrderID\tOrderDate\tRegion\tCity\tCategory\tProduct\tChannel\tSalesRep\tQuantity\tUnitPrice\tUnitCost\tDiscountPct
ORD-9001\t03/14/2025\t north america \tNew York\tEnterprise Software\tMeridian Core ERP\tDirect Enterprise\tHannah Brooks\t10\t$1,450.00\t420\t0.05
ORD-9002\t18-Mar-2025\tapac\tDehli\tCloud Hardware\tEdgeCompute Rack X4\tPartner Reseller\tKenji Sato\t-4\t2850\t\t0.08
ORD-9002\t18-Mar-2025\tapac\tDehli\tCloud Hardware\tEdgeCompute Rack X4\tPartner Reseller\tKenji Sato\t-4\t2850\t\t0.08`;

export function UploadStage({
  datasetName,
  sheetNames,
  activeSheet,
  onSelectSheet,
  rawRows,
  activeSheetMeta,
  audit,
  isCustomDataset,
  isUploading,
  uploadError,
  onUploadFile,
  onPasteData,
  onImportGoogleSheet,
  onResetSample,
  onNextStage,
  onOpenDashboard,
}: UploadStageProps) {
  const [isDragging, setIsDragging] = React.useState(false);
  const [importMode, setImportMode] = React.useState<'file' | 'paste' | 'gsheet'>('file');
  const [pasteText, setPasteText] = React.useState('');
  const [gsheetUrl, setGsheetUrl] = React.useState('');

  // Prevent browser from navigating away if user drops a spreadsheet slightly outside the dropzone
  React.useEffect(() => {
    const onWindowDragOver = (e: DragEvent) => {
      e.preventDefault();
    };
    const onWindowDrop = (e: DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer?.files?.[0];
      if (file) onUploadFile(file);
    };
    window.addEventListener('dragover', onWindowDragOver);
    window.addEventListener('drop', onWindowDrop);
    return () => {
      window.removeEventListener('dragover', onWindowDragOver);
      window.removeEventListener('drop', onWindowDrop);
    };
  }, [onUploadFile]);

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onUploadFile(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
      e.target.value = '';
    }
  };

  const handlePasteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onPasteData(pasteText);
  };

  const handleGoogleSheetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gsheetUrl.trim()) return;
    await onImportGoogleSheet(gsheetUrl.trim());
  };

  const mappingEntries = activeSheetMeta
    ? Object.entries(activeSheetMeta.columnMapping).slice(0, 8)
    : [];

  return (
    <div className="space-y-6">
      {/* Hero Banner matching Obsidian Reference Aesthetic */}
      <section className="obsidian-panel rounded-2xl p-6 lg:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="max-w-2xl space-y-2.5">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Step 1 of 6 · Client-side privacy engine · Zero cloud upload required
          </div>
          <h2 className="text-2xl lg:text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white">
            Turn any rough spreadsheet into clean data, live formulas, and Power BI dashboards
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Drop an .xlsx, .xls, .xlsm, .csv, .tsv, or .ods file, paste rows from Excel, or load a public Google Sheet link.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onNextStage}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap"
          >
            Inspect Data Profile
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setImportMode(importMode === 'paste' ? 'file' : 'paste')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full text-xs font-medium border transition-colors whitespace-nowrap ${
              importMode === 'paste'
                ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white'
                : 'text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-white/[0.06] border-zinc-200 dark:border-white/[0.12] hover:bg-zinc-200 dark:hover:bg-white/[0.11]'
            }`}
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            Paste Rows
          </button>
          <button
            type="button"
            onClick={() => setImportMode(importMode === 'gsheet' ? 'file' : 'gsheet')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full text-xs font-medium border transition-colors whitespace-nowrap ${
              importMode === 'gsheet'
                ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white'
                : 'text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-white/[0.06] border-zinc-200 dark:border-white/[0.12] hover:bg-zinc-200 dark:hover:bg-white/[0.11]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            Google Sheets
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Dropzone OR Clipboard Paste OR Google Sheets */}
        <section className="lg:col-span-8 obsidian-panel rounded-2xl p-6 space-y-4">
          {importMode === 'file' && (
            <>
              {/* Plain relative <div> (NOT <label>) with a single full-coverage transparent file input so clicking fires EXACTLY ONE native file picker */}
              <div
                onDragEnter={handleDragEnter}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`relative rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
                  isDragging
                    ? 'border-zinc-950 dark:border-white bg-zinc-100/70 dark:bg-white/[0.08]'
                    : 'border-zinc-300 dark:border-white/[0.14] hover:border-zinc-400 dark:hover:border-white/[0.28]'
                }`}
              >
                <input
                  type="file"
                  onClick={(e) => {
                    e.currentTarget.value = '';
                  }}
                  onChange={handleFileInputChange}
                  aria-label="Browse spreadsheet file"
                  className="absolute inset-0 z-10 w-full h-full opacity-0 cursor-pointer"
                />

                <div className="pointer-events-none">
                  {isUploading ? (
                    <Loader2 className="w-10 h-10 mx-auto text-zinc-400 dark:text-white animate-spin" />
                  ) : (
                    <UploadCloud className="w-10 h-10 mx-auto text-zinc-400 dark:text-zinc-300" />
                  )}

                  <h3 className="text-base font-semibold text-zinc-950 dark:text-white mt-4">
                    {isUploading
                      ? 'Parsing your workbook and detecting headers…'
                      : 'Click anywhere or drag & drop your Excel / CSV file here'}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5">
                    Supports .xlsx, .xls, .xlsm, .xlsb, .ods, .csv, and .tsv · Auto-unmerges cells & detects header rows
                  </p>

                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 whitespace-nowrap">
                      Browse Files (.xlsx, .xls, .csv, .tsv)
                    </span>
                  </div>
                </div>
              </div>

              {uploadError && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 flex items-start gap-2.5 text-xs text-red-600 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}

              {isCustomDataset && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="inline-flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      Imported {datasetName} ({rawRows.length} rows on sheet &ldquo;{activeSheet}&rdquo;)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onOpenDashboard}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap"
                    >
                      <BarChart3 className="w-3.5 h-3.5" />
                      Open Dashboard
                    </button>
                    <button
                      type="button"
                      onClick={onResetSample}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-zinc-700 dark:text-zinc-300 border border-zinc-300 dark:border-white/[0.14] hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restore Sample Dataset
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {importMode === 'paste' && (
            <form onSubmit={handlePasteSubmit} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
                    Paste Spreadsheet Rows (CSV / TSV)
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Copy cells directly from Excel or Google Sheets and paste below
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPasteText(SAMPLE_PASTE_SNIPPET)}
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300 underline hover:text-zinc-950 dark:hover:text-white whitespace-nowrap"
                >
                  Load Example Snippet
                </button>
              </div>
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={7}
                placeholder="Paste header row + data rows separated by tabs or commas..."
                aria-label="Paste spreadsheet data"
                className="w-full p-3.5 rounded-xl bg-zinc-50 dark:bg-black/40 border border-zinc-200 dark:border-white/[0.12] font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-500 dark:focus:border-white/40"
              />
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setImportMode('file')}
                  className="px-4 py-2 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white"
                >
                  Back to File Upload
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full text-xs font-semibold bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors"
                >
                  Import Pasted Data
                </button>
              </div>
            </form>
          )}

          {importMode === 'gsheet' && (
            <form onSubmit={handleGoogleSheetSubmit} className="space-y-4">
              <div>
                <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
                  Import from Google Sheets Link
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Paste any public Google Sheets URL (&ldquo;Anyone with the link can view&rdquo;)
                </p>
              </div>
              <input
                type="url"
                value={gsheetUrl}
                onChange={(e) => setGsheetUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                aria-label="Google Sheets URL"
                className="w-full h-10 px-3.5 rounded-xl bg-zinc-50 dark:bg-black/40 border border-zinc-200 dark:border-white/[0.12] text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-500 dark:focus:border-white/40"
              />
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setImportMode('file')}
                  className="px-4 py-2 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white"
                >
                  Back to File Upload
                </button>
                <button
                  type="submit"
                  disabled={isUploading || !gsheetUrl.trim()}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-semibold bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors disabled:opacity-50"
                >
                  {isUploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Import Google Sheet
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Active Workbook Summary + Sheet Selector */}
        <section className="lg:col-span-4 obsidian-panel rounded-2xl p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="w-5 h-5 text-zinc-700 dark:text-zinc-200 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs text-zinc-500 dark:text-zinc-400">Loaded Workbook</div>
                <div className="text-sm font-semibold text-zinc-950 dark:text-white truncate" title={datasetName}>
                  {datasetName}
                </div>
              </div>
            </div>

            {sheetNames.length > 1 && (
              <div>
                <label htmlFor="sheet-selector" className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                  <Layers className="w-3.5 h-3.5" />
                  Worksheet Selector ({sheetNames.length} tabs)
                </label>
                <select
                  id="sheet-selector"
                  value={activeSheet}
                  onChange={(e) => onSelectSheet(e.target.value)}
                  className="w-full h-9 px-3 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-white/[0.14] text-zinc-900 dark:text-zinc-100"
                >
                  {sheetNames.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="divide-y divide-zinc-200 dark:divide-white/[0.08] text-xs">
              <div className="py-2.5 flex justify-between">
                <span className="text-zinc-500 dark:text-zinc-400">Raw Rows Imported</span>
                <span className="font-mono font-semibold text-zinc-900 dark:text-white tabular-nums">{rawRows.length}</span>
              </div>
              {activeSheetMeta && (
                <div className="py-2.5 flex justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">Detected Header Row</span>
                  <span className="font-mono font-semibold text-zinc-900 dark:text-white tabular-nums">
                    Row #{activeSheetMeta.detectedHeaderRow} ({activeSheetMeta.originalHeaders.length} cols)
                  </span>
                </div>
              )}
              <div className="py-2.5 flex justify-between">
                <span className="text-zinc-500 dark:text-zinc-400">Anomalies Detected</span>
                <span className="font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                  {audit.totalIssuesDetected}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-zinc-500 dark:text-zinc-400">Current Health</span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {audit.dataHealthPct.toFixed(1)}%
                </span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-200 dark:border-white/[0.08] flex items-start gap-2.5 text-xs text-zinc-500 dark:text-zinc-400">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>
              All parsing, profiling, cleaning, SQL, and NumPy calculations execute locally in your browser.
            </span>
          </div>
        </section>
      </div>

      {/* Original Uploaded Sheet Preview & Auto-Detected Column Mapping */}
      {activeSheetMeta && activeSheetMeta.previewRows.length > 0 && (
        <section className="obsidian-panel rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 dark:border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Table2 className="w-4 h-4 text-zinc-600 dark:text-zinc-300 shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                  Imported Sheet Preview — {activeSheet}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Showing first {activeSheetMeta.previewRows.length} rows of {rawRows.length} total rows · Header detected on row #{activeSheetMeta.detectedHeaderRow}
                </p>
              </div>
            </div>
            {mappingEntries.length > 0 && (
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono truncate max-w-xl">
                Auto-mapped:{' '}
                {mappingEntries.map(([target, src], idx) => (
                  <span key={target}>
                    {idx > 0 ? ' · ' : ''}
                    <span className="text-zinc-800 dark:text-zinc-200">{src}</span>→{target}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-white/[0.08] bg-zinc-50/80 dark:bg-white/[0.025] text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  <th className="py-2.5 px-4 font-mono">#</th>
                  {activeSheetMeta.originalHeaders.map((h) => (
                    <th key={h} className="py-2.5 px-4 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/70 dark:divide-white/[0.06] font-mono">
                {activeSheetMeta.previewRows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-zinc-50/70 dark:hover:bg-white/[0.025]">
                    <td className="py-2 px-4 text-zinc-400 tabular-nums">{idx + 1}</td>
                    {activeSheetMeta.originalHeaders.map((h) => (
                      <td key={h} className="py-2 px-4 text-zinc-800 dark:text-zinc-200 whitespace-nowrap max-w-[220px] truncate">
                        {row[h] || '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
