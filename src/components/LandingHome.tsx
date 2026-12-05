import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Layers,
  Link2,
  Loader2,
  Moon,
  Sun,
} from 'lucide-react';
import type {
  CleanSalesRow,
  CleaningLogEntry,
  DataAuditReport,
  ImportedSheetMeta,
  RawSalesRow,
  ThemeMode,
  WorkspaceView,
} from '../types/analytics';

interface LandingHomeProps {
  datasetName: string;
  sheetNames: string[];
  activeSheet: string;
  onSelectSheet: (sheet: string) => void;
  rawRows: RawSalesRow[];
  cleanRows: CleanSalesRow[];
  audit: DataAuditReport;
  changeLog: CleaningLogEntry[];
  activeSheetMeta: ImportedSheetMeta | null;
  hasActiveResult: boolean;
  isUploading: boolean;
  uploadError: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onUploadFile: (file: File) => void;
  onPasteData: (text: string) => void;
  onImportGoogleSheet: (url: string) => Promise<void>;
  onTrySample: () => void;
  onDownloadCleanWorkbook: () => void;
  onEnterStudio: (view?: WorkspaceView) => void;
}

const SAMPLE_PASTE_SNIPPET = `OrderID\tOrderDate\tRegion\tCity\tCategory\tProduct\tChannel\tSalesRep\tQuantity\tUnitPrice\tUnitCost\tDiscountPct
ORD-9001\t03/14/2025\t north america \tNew York\tEnterprise Software\tMeridian Core ERP\tDirect Enterprise\tHannah Brooks\t10\t$1,450.00\t420\t0.05
ORD-9002\t18-Mar-2025\tapac\tDehli\tCloud Hardware\tEdgeCompute Rack X4\tPartner Reseller\tKenji Sato\t-4\t2850\t\t0.08
ORD-9002\t18-Mar-2025\tapac\tDehli\tCloud Hardware\tEdgeCompute Rack X4\tPartner Reseller\tKenji Sato\t-4\t2850\t\t0.08`;

const FAQ_ITEMS = [
  {
    q: 'Does my spreadsheet leave my browser?',
    a: 'No. Every Excel and CSV file is parsed, profiled, cleaned, and exported 100% client-side inside your browser. Only optional public Google Sheets URLs or AI formula prompts make network calls.',
  },
  {
    q: 'What does the downloaded .xlsx file contain?',
    a: 'You get a clean "Data" worksheet with live Excel formulas (Gross Revenue, Net Revenue, COGS, Gross Profit, Margin %), a second "Issues" worksheet logging every anomaly detected and fixed, plus "Executive_KPIs" and a Power BI "Dim_Date" table.',
  },
  {
    q: 'Can I clean multi-sheet workbooks or messy exports from Tally/SAP?',
    a: 'Yes. SheetSense detects banner/title rows, unmerges cells, handles formatted blank ranges, supports HTML-table exports saved as .xls, and lets you switch between every tab in your workbook.',
  },
  {
    q: 'How do I access Power BI DAX, SQL Query Lab, and Python NumPy?',
    a: 'Upload any file (or click "Open Studio" in the top bar) to enter the full SheetSense Analytics Studio with interactive Power BI dashboards, Excel Formula Studio, in-browser SQL queries, and NumPy regression/forecasting.',
  },
];

function BrandGridIcon() {
  return (
    <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#165B33] text-white shrink-0">
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <line x1="3" y1="9" x2="21" y2="9" />
        <line x1="9" y1="9" x2="9" y2="20" />
        <line x1="15" y1="9" x2="15" y2="20" />
        <line x1="3" y1="14.5" x2="21" y2="14.5" />
      </svg>
    </span>
  );
}

function FourLeafCloverIcon() {
  return (
    <svg viewBox="0 0 48 48" className="w-11 h-11 mx-auto" fill="none" aria-hidden="true">
      <path
        d="M24 23C24 14 14 8 11 14C8.5 19 15 24 24 23Z"
        fill="#399E5A"
      />
      <path
        d="M24 23C33 23 39 14 33 11C28 8.5 23 15 24 23Z"
        fill="#247B42"
      />
      <path
        d="M24 23C15 23 9 32 15 35C20 37.5 25 31 24 23Z"
        fill="#247B42"
      />
      <path
        d="M24 23C24 32 34 38 37 32C39.5 27 33 22 24 23Z"
        fill="#4CB96D"
      />
      <path
        d="M24 23C23.5 31 21 38 17 42"
        stroke="#165B33"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function LandingHome({
  datasetName,
  sheetNames,
  activeSheet,
  onSelectSheet,
  rawRows,
  cleanRows,
  audit,
  changeLog,
  activeSheetMeta,
  hasActiveResult,
  isUploading,
  uploadError,
  theme,
  onToggleTheme,
  onUploadFile,
  onPasteData,
  onImportGoogleSheet,
  onTrySample,
  onDownloadCleanWorkbook,
  onEnterStudio,
}: LandingHomeProps) {
  const [isDragging, setIsDragging] = React.useState(false);
  const [secondaryInput, setSecondaryInput] = React.useState<'none' | 'paste' | 'gsheet'>('none');
  const [pasteText, setPasteText] = React.useState('');
  const [gsheetUrl, setGsheetUrl] = React.useState('');
  const [resultTab, setResultTab] = React.useState<'data' | 'issues'>('data');
  const [openFaq, setOpenFaq] = React.useState<number | null>(0);
  const resultsRef = React.useRef<HTMLDivElement | null>(null);

  // Allow drag-and-drop anywhere on the landing viewport
  React.useEffect(() => {
    const onDragOver = (e: DragEvent) => e.preventDefault();
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer?.files?.[0];
      if (file) onUploadFile(file);
    };
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
    };
  }, [onUploadFile]);

  // Smooth-scroll to instant results whenever a fresh result activates
  React.useEffect(() => {
    if (hasActiveResult && resultsRef.current) {
      resultsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [hasActiveResult, datasetName]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onUploadFile(file);
  };

  // Compute live callout bullets for the Hero "Issues" diagram
  const issueDiagramBullets = React.useMemo(() => {
    if (!hasActiveResult) {
      return ['3 duplicates', '2 bad dates', '1 missing'];
    }
    const nonZero = audit.issuesByType
      .filter((item) => item.detectedCount > 0)
      .slice(0, 3)
      .map((item) => {
        const short = item.label
          .replace(/^Remove\s+/i, '')
          .replace(/^Standardize\s+/i, '')
          .replace(/^Impute\s+/i, '')
          .replace(/^Parse\s+/i, '')
          .toLowerCase();
        return `${item.detectedCount} ${short.slice(0, 18)}`;
      });
    return nonZero.length > 0 ? nonZero : ['0 issues found', '100% clean', 'Ready for BI'];
  }, [hasActiveResult, audit.issuesByType]);

  return (
    <div className="min-h-screen bg-white dark:bg-[#090b0a] text-[#111827] dark:text-zinc-100">
      {/* Top Bar — Exact 3-Zone CleanMyExcel Contract */}
      <header className="sticky top-0 z-30 bg-white/92 dark:bg-[#090b0a]/90 backdrop-blur-md border-b border-zinc-200/80 dark:border-white/[0.08]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 h-[72px] flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#165B33] rounded-md"
          >
            <BrandGridIcon />
            <span className="font-editorial text-[21px] font-medium tracking-[-0.01em] text-[#165B33] dark:text-emerald-300">
              SheetSense
            </span>
          </a>

          {/* Zone 2: 5 Clean Single-Line Nav Links */}
          <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-7 text-[14px] font-medium text-[#374151] dark:text-zinc-300">
            <a href="#features" className="hover:text-[#165B33] dark:hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#ai-cleaning" className="hover:text-[#165B33] dark:hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0">
              AI Data Cleaning
            </a>
            <a href="#how-it-works" className="hover:text-[#165B33] dark:hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <button
              type="button"
              onClick={() => onEnterStudio('dashboard')}
              className="hover:text-[#165B33] dark:hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Analytics Studio
            </button>
            <a href="#faq" className="hover:text-[#165B33] dark:hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0">
              FAQ
            </a>
          </nav>

          {/* Zone 3: 1 Primary Forest-Green Pill CTA */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onEnterStudio('dashboard')}
              className="px-6 py-2.5 rounded-full text-[14px] font-semibold bg-[#165B33] hover:bg-[#114727] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Studio
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Section — CleanMyExcel.io Signature Layout */}
        <section className="max-w-[1160px] mx-auto px-5 sm:px-8 pt-12 sm:pt-16 pb-16 sm:pb-20">
          {/* Editorial Kicker + Headline + Subcopy */}
          <div className="text-center max-w-[1060px] mx-auto">
            <div className="inline-flex items-center gap-2.5 text-[12px] font-semibold tracking-[0.14em] uppercase text-[#165B33] dark:text-emerald-400">
              <span className="w-5 h-[1.5px] bg-[#165B33] dark:bg-emerald-400" aria-hidden="true" />
              <span>AI for Excel &amp; CSV</span>
            </div>

            <h1 className="font-editorial text-[2.25rem] sm:text-[2.9rem] lg:text-[3.35rem] leading-[1.15] tracking-[-0.02em] font-normal text-[#111827] dark:text-white mt-5">
              AI data cleaning for Excel &amp; CSV,{' '}
              <span className="relative inline-block italic text-[#165B33] dark:text-emerald-400 font-normal">
                done for you
                <svg
                  viewBox="0 0 260 16"
                  fill="none"
                  aria-hidden="true"
                  className="absolute left-0 -bottom-1.5 w-full h-[12px] text-[#165B33] dark:text-emerald-400"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M3 10.5C48 4.5 112 13.5 168 7.5C204 4 234 7.5 257 10.5"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="mt-7 text-[16px] sm:text-[17.5px] leading-[1.68] text-[#4B5563] dark:text-zinc-300 max-w-[660px] mx-auto">
              Upload any sheet of Excel or CSV. We apply years of data-cleaning expertise in one pass: tidy structure, correct types, every issue flagged. No prompting, no configuration, no sign-up.
            </p>
          </div>

          {/* 2-Column Focal Row: Visual Diagram (Left) + Upload Dropzone Card (Right) */}
          <div className="mt-14 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left: Messy Sheet -> Clean Data + Issues Visual Diagram */}
            <div className="lg:col-span-7 flex flex-col items-center">
              <div className="w-full flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-5">
                {/* Messy Sheet 1 Card */}
                <div className="flex flex-col items-center w-[210px]">
                  <div className="relative w-full pt-5">
                    <div className="absolute top-0 left-3 px-2.5 py-0.5 rounded-t-md bg-white dark:bg-zinc-900 border border-b-0 border-zinc-200 dark:border-white/10 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                      Sheet 1
                    </div>
                    <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 shadow-[0_6px_22px_rgba(15,23,42,0.05)] p-3">
                      <div className="grid grid-cols-4 gap-1.5">
                        <div className="h-3.5 rounded-[3px] bg-[#DF6452]" />
                        <div className="h-3.5 rounded-[3px] bg-zinc-200 dark:bg-zinc-700" />
                        <div className="h-3.5 rounded-[3px] border border-dashed border-zinc-300 dark:border-zinc-600" />
                        <div className="h-3.5 rounded-[3px] bg-zinc-200 dark:bg-zinc-700" />

                        <div className="h-3.5 rounded-[3px] bg-zinc-100 dark:bg-zinc-800" />
                        <div className="h-3.5 rounded-[3px] bg-[#F3BF4F]" />
                        <div className="h-3.5 rounded-[3px] bg-zinc-100 dark:bg-zinc-800" />
                        <div className="h-3.5 rounded-[3px] bg-[#DF6452]" />

                        <div className="h-3.5 rounded-[3px] border border-dashed border-zinc-300 dark:border-zinc-600" />
                        <div className="h-3.5 rounded-[3px] bg-zinc-100 dark:bg-zinc-800" />
                        <div className="h-3.5 rounded-[3px] bg-[#F3BF4F]" />
                        <div className="h-3.5 rounded-[3px] bg-zinc-100 dark:bg-zinc-800" />

                        <div className="h-3.5 rounded-[3px] bg-zinc-100 dark:bg-zinc-800" />
                        <div className="h-3.5 rounded-[3px] border border-dashed border-zinc-300 dark:border-zinc-600" />
                        <div className="h-3.5 rounded-[3px] bg-zinc-100 dark:bg-zinc-800" />
                        <div className="h-3.5 rounded-[3px] bg-zinc-100 dark:bg-zinc-800" />
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 text-center">
                    <div className="text-[13.5px] font-semibold text-[#111827] dark:text-white">
                      One messy sheet
                    </div>
                    <p className="text-[12.5px] leading-snug text-[#6B7280] dark:text-zinc-400 mt-1">
                      scattered tables, blanks, duplicates, mixed formats
                    </p>
                  </div>
                </div>

                {/* Slender Forest-Green Arrow */}
                <div className="text-[#165B33] dark:text-emerald-400 shrink-0 rotate-90 sm:rotate-0 sm:-mt-12" aria-hidden="true">
                  <svg width="42" height="20" viewBox="0 0 42 20" fill="none">
                    <path d="M2 10H38M38 10L30 3M38 10L30 17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>

                {/* Clean Data Card + Overlapping Amber Issues Sheet */}
                <div className="flex flex-col items-center w-[285px]">
                  <div className="relative w-full pt-5 flex items-start">
                    {/* Clean Data Card */}
                    <div className="relative w-[190px] shrink-0">
                      <div className="absolute -top-5 left-3 px-2.5 py-0.5 rounded-t-md bg-[#165B33] text-[11px] font-semibold text-white">
                        Data
                      </div>
                      <div className="rounded-xl bg-white dark:bg-zinc-900 border border-[#C6DEC9] dark:border-emerald-800/60 shadow-[0_6px_22px_rgba(22,91,51,0.08)] p-3">
                        <div className="grid grid-cols-4 gap-1.5">
                          <div className="h-3.5 rounded-[3px] bg-[#165B33]" />
                          <div className="h-3.5 rounded-[3px] bg-[#165B33]" />
                          <div className="h-3.5 rounded-[3px] bg-[#165B33]" />
                          <div className="h-3.5 rounded-[3px] bg-[#165B33]" />

                          {Array.from({ length: 12 }).map((_, idx) => (
                            <div
                              key={idx}
                              className={`h-3.5 rounded-[3px] ${
                                Math.floor(idx / 4) % 2 === 0
                                  ? 'bg-[#EEF5F0] dark:bg-emerald-950/50'
                                  : 'bg-[#F6FAF7] dark:bg-emerald-950/30'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Overlapping Warm Amber Issues Sheet */}
                    <div className="relative -ml-3 mt-1 w-[118px] shrink-0">
                      <div className="absolute -top-4 right-2 px-2 py-0.5 rounded-t-md bg-[#FEF5D6] dark:bg-amber-950 border border-b-0 border-[#EED384] dark:border-amber-700/60 inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#92540F] dark:text-amber-300">
                        <AlertTriangle className="w-2.5 h-2.5" />
                        Issues
                      </div>
                      <div className="rounded-xl bg-[#FEF8E2] dark:bg-amber-950/60 border border-[#EED384] dark:border-amber-700/60 shadow-sm px-2.5 py-3 space-y-1.5 text-[11px] font-medium text-[#92540F] dark:text-amber-200 tabular-nums">
                        {issueDiagramBullets.map((line, i) => (
                          <div key={i} className="truncate">
                            {line}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 text-center max-w-[230px]">
                    <div className="text-[13.5px] font-semibold text-[#111827] dark:text-white">
                      One clean, tidy table
                    </div>
                    <p className="text-[12.5px] leading-snug text-[#6B7280] dark:text-zinc-400 mt-1">
                      + a second sheet listing every issue found
                    </p>
                  </div>
                </div>
              </div>

              {/* Subtle Hairline Divider + Honest Capabilities Row */}
              <div className="w-full max-w-[520px] mt-7 pt-5 border-t border-zinc-200/80 dark:border-white/[0.08] flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[12.5px] text-[#4B5563] dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#165B33] dark:text-emerald-400" />
                  Multi-tab workbooks &amp; live Excel formulas
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#165B33] dark:text-emerald-400" />
                  Power BI, SQL &amp; NumPy Studio included
                </span>
              </div>
            </div>

            {/* Right: Iconic CleanMyExcel Dashed Green Upload Dropzone Card */}
            <div className="lg:col-span-5">
              <div className="rounded-[28px] bg-white dark:bg-zinc-900/90 border border-zinc-200/90 dark:border-white/10 shadow-[0_14px_44px_rgba(15,23,42,0.06)] p-4">
                {/* Plain relative <div> (NOT <label>) with single full-coverage transparent file input -> guaranteed single click activation */}
                <div
                  onDragEnter={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDragging(true);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!isDragging) setIsDragging(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDragging(false);
                  }}
                  onDrop={handleDrop}
                  className={`relative rounded-[20px] border-[1.5px] border-dashed px-6 py-11 text-center transition-colors duration-150 ${
                    isDragging
                      ? 'border-[#165B33] bg-[#EAF6EE] dark:bg-emerald-950/40'
                      : 'border-[#85B698] dark:border-emerald-700/70 bg-[#FAFDFB] dark:bg-emerald-950/15 hover:bg-[#F2F9F4] dark:hover:bg-emerald-950/25'
                  }`}
                >
                  <input
                    type="file"
                    onClick={(e) => {
                      e.currentTarget.value = '';
                    }}
                    onChange={handleFileChange}
                    aria-label="Drag and Drop or Click to Upload your Excel or CSV File"
                    className="absolute inset-0 z-10 w-full h-full opacity-0 cursor-pointer"
                  />

                  <div className="pointer-events-none">
                    {isUploading ? (
                      <Loader2 className="w-10 h-10 mx-auto text-[#165B33] dark:text-emerald-400 animate-spin" />
                    ) : (
                      <FourLeafCloverIcon />
                    )}

                    <h2 className="font-editorial text-[22px] sm:text-[24px] leading-snug text-[#165B33] dark:text-emerald-300 mt-5">
                      {isUploading
                        ? 'Cleaning your spreadsheet…'
                        : 'Drag & Drop or Click to Upload your File'}
                    </h2>

                    <p className="mt-3 text-[13px] text-[#374151] dark:text-zinc-300">
                      <span className="font-semibold text-[#111827] dark:text-white">Allowed:</span>{' '}
                      .xlsx, .xls, .csv, .tsv <span aria-hidden="true">·</span>{' '}
                      <span className="font-semibold text-[#111827] dark:text-white">Multi-sheet ready</span>
                    </p>

                    <p className="mt-2 text-[12.5px] leading-relaxed text-[#6B7280] dark:text-zinc-400 max-w-[300px] mx-auto">
                      Auto-detects header rows, unmerges cells, fixes dates &amp; typos, and builds your clean table locally.
                    </p>
                  </div>
                </div>
              </div>

              {/* Error feedback right below upload box */}
              {uploadError && (
                <div
                  role="alert"
                  className="mt-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 px-4 py-3 flex items-start gap-2 text-xs text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}

              {/* Subtle Quick Actions underneath Upload Card */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-[12.5px] text-[#4B5563] dark:text-zinc-400">
                <button
                  type="button"
                  onClick={onTrySample}
                  className="font-medium text-[#165B33] dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Try messy sample file
                </button>
                <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">·</span>
                <button
                  type="button"
                  onClick={() => setSecondaryInput(secondaryInput === 'paste' ? 'none' : 'paste')}
                  className="inline-flex items-center gap-1 hover:text-[#165B33] dark:hover:text-emerald-300 transition-colors cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  Paste rows
                </button>
                <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">·</span>
                <button
                  type="button"
                  onClick={() => setSecondaryInput(secondaryInput === 'gsheet' ? 'none' : 'gsheet')}
                  className="inline-flex items-center gap-1 hover:text-[#165B33] dark:hover:text-emerald-300 transition-colors cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Google Sheets link
                </button>
              </div>

              {/* Optional Expandable Paste or Google Sheets Drawer */}
              {secondaryInput === 'paste' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onPasteData(pasteText);
                    setSecondaryInput('none');
                  }}
                  className="mt-4 rounded-2xl border border-zinc-200 dark:border-white/10 bg-[#FAFAF9] dark:bg-zinc-900 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#111827] dark:text-white">Paste Excel / CSV rows</span>
                    <button
                      type="button"
                      onClick={() => setPasteText(SAMPLE_PASTE_SNIPPET)}
                      className="text-[#165B33] dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Load snippet
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder="Paste header row + rows from Excel or Google Sheets..."
                    aria-label="Paste spreadsheet rows"
                    className="w-full p-2.5 rounded-lg bg-white dark:bg-black/40 border border-zinc-200 dark:border-white/10 font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#165B33]"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setSecondaryInput('none')}
                      className="px-3 py-1.5 text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-950"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[#165B33] hover:bg-[#114727] text-white"
                    >
                      Clean Pasted Data
                    </button>
                  </div>
                </form>
              )}

              {secondaryInput === 'gsheet' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!gsheetUrl.trim()) return;
                    await onImportGoogleSheet(gsheetUrl.trim());
                    setSecondaryInput('none');
                  }}
                  className="mt-4 rounded-2xl border border-zinc-200 dark:border-white/10 bg-[#FAFAF9] dark:bg-zinc-900 p-4 space-y-3"
                >
                  <div className="text-xs font-semibold text-[#111827] dark:text-white">
                    Import public Google Sheets URL
                  </div>
                  <input
                    type="url"
                    value={gsheetUrl}
                    onChange={(e) => setGsheetUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    aria-label="Google Sheets URL"
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-black/40 border border-zinc-200 dark:border-white/10 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#165B33]"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setSecondaryInput('none')}
                      className="px-3 py-1.5 text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-950"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isUploading || !gsheetUrl.trim()}
                      className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[#165B33] hover:bg-[#114727] text-white disabled:opacity-50"
                    >
                      Clean Google Sheet
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </section>

        {/* Instant 1-Pass Clean Results Panel (appears immediately after upload or Try Sample) */}
        {hasActiveResult && (
          <section
            ref={resultsRef}
            aria-label="Instant Cleaned Workbook Results"
            className="scroll-mt-20 border-y border-zinc-200 dark:border-white/[0.08] bg-[#F8FBF9] dark:bg-emerald-950/10 py-12"
          >
            <div className="max-w-[1160px] mx-auto px-5 sm:px-8 space-y-6">
              {/* Result Summary Bar */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#165B33] dark:text-emerald-400 font-semibold">
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>{datasetName}</span>
                    <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">·</span>
                    <span className="tabular-nums">
                      {rawRows.length} raw rows → {cleanRows.length} clean rows
                    </span>
                    <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">·</span>
                    <span className="tabular-nums">{audit.totalIssuesResolved} issues fixed</span>
                    <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">·</span>
                    <span className="tabular-nums">{audit.dataHealthPct.toFixed(1)}% health</span>
                  </div>
                  <h2 className="font-editorial text-2xl sm:text-3xl text-[#111827] dark:text-white">
                    Your clean workbook is ready
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  {sheetNames.length > 1 && (
                    <div className="inline-flex items-center gap-2">
                      <Layers className="w-3.5 h-3.5 text-zinc-500" />
                      <select
                        value={activeSheet}
                        onChange={(e) => onSelectSheet(e.target.value)}
                        aria-label="Select worksheet tab"
                        className="h-10 px-3 rounded-full text-xs font-medium bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-white/15 text-zinc-800 dark:text-zinc-100"
                      >
                        {sheetNames.map((s) => (
                          <option key={s} value={s}>
                            Tab: {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={onDownloadCleanWorkbook}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold bg-[#165B33] hover:bg-[#114727] text-white transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Download Clean .xlsx
                  </button>

                  <button
                    type="button"
                    onClick={() => onEnterStudio('dashboard')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold bg-white dark:bg-zinc-900 text-[#111827] dark:text-white border border-zinc-300 dark:border-white/15 hover:border-[#165B33] dark:hover:border-emerald-500 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <BarChart3 className="w-4 h-4 text-[#165B33] dark:text-emerald-400" />
                    Open Full Analytics Studio
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Two-Sheet Preview Container (Sheet 1: Data | Sheet 2: Issues) */}
              <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 overflow-hidden shadow-xs">
                <div className="px-5 py-3 border-b border-zinc-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 bg-[#FAFAF9] dark:bg-white/[0.02]">
                  <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => setResultTab('data')}
                      className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        resultTab === 'data'
                          ? 'bg-[#165B33] text-white'
                          : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
                      }`}
                    >
                      Sheet 1: Data ({cleanRows.length} rows)
                    </button>
                    <button
                      type="button"
                      onClick={() => setResultTab('issues')}
                      className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        resultTab === 'issues'
                          ? 'bg-[#FEF3C7] text-[#92400E] border border-[#F5D06B]'
                          : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
                      }`}
                    >
                      Sheet 2: Issues ({changeLog.length} logged)
                    </button>
                  </div>

                  {activeSheetMeta && (
                    <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                      Header detected on Row #{activeSheetMeta.detectedHeaderRow} · {activeSheetMeta.originalHeaders.length} source columns
                    </span>
                  )}
                </div>

                {resultTab === 'data' ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#165B33] text-white text-[11px] font-medium">
                          <th className="py-2.5 px-4 whitespace-nowrap">OrderID</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Date</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Region</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">City</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Category</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Product</th>
                          <th className="py-2.5 px-4 text-right whitespace-nowrap">Qty</th>
                          <th className="py-2.5 px-4 text-right whitespace-nowrap">Net Revenue</th>
                          <th className="py-2.5 px-4 text-right whitespace-nowrap">Margin %</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.06] font-mono">
                        {cleanRows.slice(0, 12).map((row) => (
                          <tr key={row.rowIndex} className="hover:bg-[#F5FAF7] dark:hover:bg-white/[0.03]">
                            <td className="py-2.5 px-4 font-medium text-zinc-900 dark:text-white whitespace-nowrap">{row.OrderID}</td>
                            <td className="py-2.5 px-4 text-zinc-600 dark:text-zinc-300 tabular-nums whitespace-nowrap">{row.OrderDate}</td>
                            <td className="py-2.5 px-4 text-zinc-700 dark:text-zinc-200 whitespace-nowrap">{row.Region}</td>
                            <td className="py-2.5 px-4 text-zinc-600 dark:text-zinc-300 whitespace-nowrap">{row.City}</td>
                            <td className="py-2.5 px-4 text-zinc-600 dark:text-zinc-300 whitespace-nowrap">{row.Category}</td>
                            <td className="py-2.5 px-4 text-zinc-800 dark:text-zinc-200 max-w-[200px] truncate">{row.Product}</td>
                            <td className="py-2.5 px-4 text-right text-zinc-700 dark:text-zinc-200 tabular-nums">{row.Quantity}</td>
                            <td className="py-2.5 px-4 text-right font-semibold text-[#165B33] dark:text-emerald-400 tabular-nums">
                              ${row.NetRevenue.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                            </td>
                            <td className="py-2.5 px-4 text-right text-zinc-600 dark:text-zinc-300 tabular-nums">
                              {row.MarginPct.toFixed(1)}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {cleanRows.length > 12 && (
                      <div className="px-5 py-3 border-t border-zinc-100 dark:border-white/[0.06] flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 bg-[#FAFAF9] dark:bg-white/[0.015]">
                        <span>Showing first 12 of {cleanRows.length} cleaned rows</span>
                        <button
                          type="button"
                          onClick={() => onEnterStudio('excel')}
                          className="font-semibold text-[#165B33] dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          Inspect all {cleanRows.length} rows in Formula Studio →
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    {changeLog.length === 0 ? (
                      <div className="p-8 text-center text-sm text-zinc-500">
                        Zero issues detected — this spreadsheet is already clean.
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#FEF8E2] dark:bg-amber-950/50 text-[#92540F] dark:text-amber-300 text-[11px] font-semibold border-b border-[#EED384] dark:border-amber-800/50">
                            <th className="py-2.5 px-4 whitespace-nowrap">Row</th>
                            <th className="py-2.5 px-4 whitespace-nowrap">Column</th>
                            <th className="py-2.5 px-4 whitespace-nowrap">Issue &amp; Fix Applied</th>
                            <th className="py-2.5 px-4 whitespace-nowrap">Original</th>
                            <th className="py-2.5 px-4 whitespace-nowrap">Cleaned</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                          {changeLog.slice(0, 15).map((entry, idx) => (
                            <tr key={`${entry.rowIndex}-${entry.field}-${idx}`} className="hover:bg-amber-50/40 dark:hover:bg-white/[0.02]">
                              <td className="py-2.5 px-4 font-mono text-zinc-500 tabular-nums">#{entry.rowIndex}</td>
                              <td className="py-2.5 px-4 font-medium text-zinc-800 dark:text-zinc-200">{entry.field}</td>
                              <td className="py-2.5 px-4 text-zinc-600 dark:text-zinc-300">{entry.rule}</td>
                              <td className="py-2.5 px-4 font-mono text-red-600 dark:text-red-400 max-w-[180px] truncate">
                                {entry.before || '(blank)'}
                              </td>
                              <td className="py-2.5 px-4 font-mono text-[#165B33] dark:text-emerald-400 max-w-[180px] truncate">
                                {entry.after}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Features / AI Data Cleaning Section */}
        <section id="features" className="scroll-mt-20 border-t border-zinc-200/80 dark:border-white/[0.08] py-18 sm:py-22">
          <div id="ai-cleaning" className="max-w-[1160px] mx-auto px-5 sm:px-8">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2.5 text-[12px] font-semibold tracking-[0.14em] uppercase text-[#165B33] dark:text-emerald-400">
                <span className="w-5 h-[1.5px] bg-[#165B33] dark:bg-emerald-400" aria-hidden="true" />
                <span>What gets cleaned automatically</span>
              </div>
              <h2 className="font-editorial text-3xl sm:text-[2.5rem] leading-[1.15] text-[#111827] dark:text-white mt-3">
                Built for real, rough spreadsheets — not textbook CSVs
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-7 rounded-2xl border border-zinc-200 dark:border-white/10 bg-[#FAFAF9] dark:bg-white/[0.02] p-7 space-y-3">
                <div className="text-xs font-mono text-[#165B33] dark:text-emerald-400 font-semibold">01. Structure &amp; Header Recovery</div>
                <h3 className="text-lg font-semibold text-[#111827] dark:text-white">
                  Skips banner titles, unmerges cells, and trims formatted blank ranges
                </h3>
                <p className="text-sm leading-relaxed text-[#4B5563] dark:text-zinc-400">
                  Real corporate Excel sheets start with merged report titles, blank spacer rows, subtotal footers, and styled empty columns out to XFD. SheetSense locates the true header row, fills down merged blocks, and drops junk rows in one pass.
                </p>
              </div>

              <div className="md:col-span-5 rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.02] p-7 space-y-3">
                <div className="text-xs font-mono text-[#165B33] dark:text-emerald-400 font-semibold">02. Dates, Currency &amp; Errors</div>
                <h3 className="text-lg font-semibold text-[#111827] dark:text-white">
                  Normalizes mixed dates &amp; text numbers
                </h3>
                <p className="text-sm leading-relaxed text-[#4B5563] dark:text-zinc-400">
                  Converts Excel serial numbers, US/EU date strings, formatted currency symbols, and <span className="font-mono text-xs">#N/A</span> / <span className="font-mono text-xs">#DIV/0!</span> errors into consistent numeric and ISO-8601 date columns.
                </p>
              </div>

              <div className="md:col-span-5 rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.02] p-7 space-y-3">
                <div className="text-xs font-mono text-[#165B33] dark:text-emerald-400 font-semibold">03. Deduplication &amp; Fuzzy Typos</div>
                <h3 className="text-lg font-semibold text-[#111827] dark:text-white">
                  Catches duplicates and spelling drift
                </h3>
                <p className="text-sm leading-relaxed text-[#4B5563] dark:text-zinc-400">
                  Flags exact duplicate records, normalizes inconsistent city and region spellings (like Dehli/DELHI → Delhi), imputes missing unit costs by category median, and logs every change on the Issues sheet.
                </p>
              </div>

              <div className="md:col-span-7 rounded-2xl border border-[#C6DEC9] dark:border-emerald-800/50 bg-[#F3F9F5] dark:bg-emerald-950/20 p-7 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="text-xs font-mono text-[#165B33] dark:text-emerald-400 font-semibold">04. Beyond Cleaning — Complete BI Workbench</div>
                  <h3 className="text-lg font-semibold text-[#111827] dark:text-white">
                    Jump straight into Power BI DAX, SQL Query Lab &amp; Python NumPy
                  </h3>
                  <p className="text-sm leading-relaxed text-[#4B5563] dark:text-zinc-300">
                    Your cleaned sheet immediately feeds interactive executive dashboards, live Excel formulas (<span className="font-mono text-xs">SUMIFS</span>, <span className="font-mono text-xs">XLOOKUP</span>), Power Query M-scripts, <span className="font-mono text-xs">.pbids</span> files, SQL joins, and NumPy Monte Carlo forecasting.
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => onEnterStudio('dashboard')}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-[#165B33] dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Explore the Analytics Studio
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="scroll-mt-20 border-t border-zinc-200/80 dark:border-white/[0.08] bg-[#FAFAF9] dark:bg-white/[0.015] py-18">
          <div className="max-w-[1160px] mx-auto px-5 sm:px-8">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-2.5 text-[12px] font-semibold tracking-[0.14em] uppercase text-[#165B33] dark:text-emerald-400">
                <span className="w-5 h-[1.5px] bg-[#165B33] dark:bg-emerald-400" aria-hidden="true" />
                <span>How It Works</span>
              </div>
              <h2 className="font-editorial text-3xl sm:text-[2.4rem] leading-[1.15] text-[#111827] dark:text-white mt-3">
                From rough file to tidy data in three steps
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8">
              {[
                {
                  step: '01',
                  title: 'Drop any Excel or CSV file',
                  desc: 'Drag and drop .xlsx, .xls, .xlsm, .csv, or .tsv files, paste directly from Excel, or load a public Google Sheet.',
                },
                {
                  step: '02',
                  title: 'One-pass cleaning & issue audit',
                  desc: 'Our engine repairs headers, types, dates, typos, and duplicates locally while building a transparent row-by-row Issues sheet.',
                },
                {
                  step: '03',
                  title: 'Download .xlsx or open Studio',
                  desc: 'Download your clean multi-tab workbook with live formulas, or launch Power BI dashboards, SQL queries, and NumPy modeling.',
                },
              ].map((item) => (
                <div key={item.step} className="pt-5 border-t border-zinc-300 dark:border-white/15 space-y-2.5">
                  <div className="font-mono text-xs font-semibold text-[#165B33] dark:text-emerald-400">{item.step}</div>
                  <h3 className="text-base font-semibold text-[#111827] dark:text-white">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-[#4B5563] dark:text-zinc-400">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section id="faq" className="scroll-mt-20 border-t border-zinc-200/80 dark:border-white/[0.08] py-18">
          <div className="max-w-[820px] mx-auto px-5 sm:px-8">
            <div className="text-center">
              <div className="inline-flex items-center gap-2.5 text-[12px] font-semibold tracking-[0.14em] uppercase text-[#165B33] dark:text-emerald-400">
                <span className="w-5 h-[1.5px] bg-[#165B33] dark:bg-emerald-400" aria-hidden="true" />
                <span>Frequently Asked Questions</span>
              </div>
              <h2 className="font-editorial text-3xl sm:text-[2.3rem] text-[#111827] dark:text-white mt-3">
                Everything you need to know
              </h2>
            </div>

            <div className="mt-10 divide-y divide-zinc-200 dark:divide-white/10 border-y border-zinc-200 dark:border-white/10">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="text-[15px] font-semibold text-[#111827] dark:text-white">{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-zinc-500 shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-5 text-sm leading-relaxed text-[#4B5563] dark:text-zinc-400">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-zinc-200/80 dark:border-white/[0.08] py-8">
        <div className="max-w-[1160px] mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#6B7280] dark:text-zinc-400">
          <div className="flex items-center gap-2.5">
            <BrandGridIcon />
            <span className="font-editorial text-base text-[#165B33] dark:text-emerald-300">SheetSense</span>
            <span aria-hidden="true">·</span>
            <span>Client-side Excel, SQL, Power BI &amp; NumPy workbench</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => onEnterStudio('dashboard')}
              className="hover:text-[#165B33] dark:hover:text-emerald-300 transition-colors cursor-pointer"
            >
              Analytics Studio
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle light and dark theme"
              className="inline-flex items-center gap-1.5 hover:text-[#165B33] dark:hover:text-emerald-300 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
