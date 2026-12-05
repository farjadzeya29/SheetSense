import React from 'react';
import { AlertCircle, CheckCircle2, Download, Menu, Upload, X } from 'lucide-react';
import { CleanStage } from './components/CleanStage';
import { CommandPalette, type CommandItem } from './components/CommandPalette';
import { ExcelWorkbench } from './components/ExcelWorkbench';
import { LandingHome } from './components/LandingHome';
import { NumpyStudio } from './components/NumpyStudio';
import { PowerBIDashboard } from './components/PowerBIDashboard';
import { PowerBIExportStage } from './components/PowerBIExportStage';
import { ProfileStage } from './components/ProfileStage';
import { Sidebar } from './components/Sidebar';
import { SqlLab } from './components/SqlLab';
import { UploadStage } from './components/UploadStage';
import { SAMPLE_DATASET_NAME, generateSampleRawDataset } from './data/sampleDataset';
import {
  IMPROVED_CLEANING_CONFIG,
  RAW_CLEANING_CONFIG,
  exportImprovedExcelWorkbook,
  exportPbidsFile,
  parsePastedSpreadsheetText,
  parseUploadedWorkbookWithSheets,
  processExcelDataset,
  profileRawDataset,
} from './engine/dataCleaner';
import type {
  AppLanguage,
  CleaningConfig,
  CleaningRecipe,
  ImportedSheetMeta,
  MissingStrategy,
  RawSalesRow,
  ThemeMode,
  WorkspaceView,
} from './types/analytics';
import { UI_COPY } from './utils/i18n';

const GUIDED_STEPS: WorkspaceView[] = ['upload', 'profile', 'clean', 'excel', 'dashboard', 'powerbi'];
const RECIPES_STORAGE_KEY = 'sheetsense_recipes_v1';

function loadSavedRecipes(): CleaningRecipe[] {
  try {
    const raw = window.localStorage.getItem(RECIPES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

class WorkspaceErrorBoundary extends React.Component<
  { children: React.ReactNode; onReset: () => void },
  { errorMessage: string | null }
> {
  constructor(props: { children: React.ReactNode; onReset: () => void }) {
    super(props);
    this.state = { errorMessage: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { errorMessage: error?.message || 'Unexpected rendering error on this workbook.' };
  }

  render() {
    if (this.state.errorMessage) {
      return (
        <div className="obsidian-panel rounded-2xl p-8 text-center space-y-4">
          <div className="text-sm font-semibold text-red-500">Could not render this view for the imported data</div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
            {this.state.errorMessage}
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ errorMessage: null });
              this.props.onReset();
            }}
            className="px-4 py-2 rounded-full text-xs font-semibold bg-[#165B33] text-white"
          >
            Restore Sample Dataset
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  // Start on the CleanMyExcel-inspired Landing screen unless ?autostart=1 is provided
  const [showStudio, setShowStudio] = React.useState<boolean>(() => {
    try {
      return new URLSearchParams(window.location.search).get('autostart') === '1';
    } catch {
      return false;
    }
  });
  const [hasLandingResult, setHasLandingResult] = React.useState<boolean>(false);
  const [activeView, setActiveView] = React.useState<WorkspaceView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [paletteOpen, setPaletteOpen] = React.useState(false);

  // Clean Light theme by default matching CleanMyExcel.io aesthetic, with Dark toggle preserved
  const [theme, setTheme] = React.useState<ThemeMode>('light');
  const [language, setLanguage] = React.useState<AppLanguage>('en');

  // Workbook + Multi-sheet state
  const [datasetName, setDatasetName] = React.useState<string>(SAMPLE_DATASET_NAME);
  const [isCustomDataset, setIsCustomDataset] = React.useState<boolean>(false);
  const [sheetsMap, setSheetsMap] = React.useState<Record<string, RawSalesRow[]>>(() => ({
    Sales_2025: generateSampleRawDataset(),
  }));
  const [sheetsMetaMap, setSheetsMetaMap] = React.useState<Record<string, ImportedSheetMeta>>({});
  const [activeSheet, setActiveSheet] = React.useState<string>('Sales_2025');
  const [isUploading, setIsUploading] = React.useState<boolean>(false);

  // Cleaning Config with Undo / Redo History
  const [configHistory, setConfigHistory] = React.useState<CleaningConfig[]>([IMPROVED_CLEANING_CONFIG]);
  const [historyIdx, setHistoryIdx] = React.useState<number>(0);
  const cleaningConfig = configHistory[historyIdx];

  const [recipes, setRecipes] = React.useState<CleaningRecipe[]>(() => loadSavedRecipes());
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);

  const showToast = React.useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((cur) => (cur === message ? null : cur)), 2800);
  }, []);

  // Sync Tailwind v4 `.dark` class on <html>
  React.useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [theme]);

  // Global Ctrl+K / Cmd+K shortcut
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const rawRows = sheetsMap[activeSheet] ?? [];
  const sheetNames = Object.keys(sheetsMap);

  const profile = React.useMemo(() => profileRawDataset(rawRows), [rawRows]);
  const processed = React.useMemo(
    () => processExcelDataset(rawRows, cleaningConfig),
    [rawRows, cleaningConfig]
  );

  const pushConfig = (next: CleaningConfig) => {
    setConfigHistory((prev) => [...prev.slice(0, historyIdx + 1), next]);
    setHistoryIdx((idx) => idx + 1);
  };

  const handleToggleRule = (key: keyof CleaningConfig) => {
    if (key === 'missingStrategy') return;
    pushConfig({ ...cleaningConfig, [key]: !cleaningConfig[key] });
  };

  const handleChangeMissingStrategy = (strategy: MissingStrategy) => {
    pushConfig({ ...cleaningConfig, missingStrategy: strategy });
  };

  const handleApplyAllImprovements = () => {
    pushConfig({ ...IMPROVED_CLEANING_CONFIG, maskSensitiveData: cleaningConfig.maskSensitiveData, missingStrategy: cleaningConfig.missingStrategy });
    showToast('Auto-Clean applied across all rules.');
  };

  const handleResetToRaw = () => {
    pushConfig(RAW_CLEANING_CONFIG);
    showToast('Switched to raw uncleaned Excel data.');
  };

  const handleUndo = () => setHistoryIdx((i) => Math.max(0, i - 1));
  const handleRedo = () => setHistoryIdx((i) => Math.min(configHistory.length - 1, i + 1));

  const handleSaveRecipe = (name: string) => {
    const next: CleaningRecipe = {
      id: `rec-${Date.now()}`,
      name,
      createdAt: new Date().toISOString(),
      config: cleaningConfig,
    };
    const updated = [next, ...recipes].slice(0, 12);
    setRecipes(updated);
    try {
      window.localStorage.setItem(RECIPES_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage quota errors
    }
    showToast(`Saved recipe "${name}".`);
  };

  const handleApplyRecipe = (recipe: CleaningRecipe) => {
    pushConfig(recipe.config);
    showToast(`Applied recipe "${recipe.name}".`);
  };

  const handleDeleteRecipe = (id: string) => {
    const updated = recipes.filter((r) => r.id !== id);
    setRecipes(updated);
    try {
      window.localStorage.setItem(RECIPES_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore
    }
  };

  const handleUpdateRawCell = (rowIndex: number, field: keyof RawSalesRow, value: string | number) => {
    setSheetsMap((prev) => ({
      ...prev,
      [activeSheet]: (prev[activeSheet] ?? []).map((row) =>
        row.rowIndex === rowIndex ? { ...row, [field]: value } : row
      ),
    }));
    showToast(`Updated ${String(field)} on row #${rowIndex + 1}.`);
  };

  const handleUploadFile = React.useCallback(async (file: File) => {
    setUploadError(null);
    setIsUploading(true);
    try {
      const { sheetNames: names, sheetsData, sheetsMeta } = await parseUploadedWorkbookWithSheets(file);
      setSheetsMap(sheetsData);
      setSheetsMetaMap(sheetsMeta);
      setActiveSheet(names[0]);
      setDatasetName(file.name);
      setIsCustomDataset(true);
      setHasLandingResult(true);
      setConfigHistory([IMPROVED_CLEANING_CONFIG]);
      setHistoryIdx(0);
      if (showStudio) {
        setActiveView('upload');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      const totalRows = sheetsData[names[0]]?.length ?? 0;
      showToast(`Cleaned ${file.name} (${totalRows} rows · ${names.length} sheet${names.length > 1 ? 's' : ''}).`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to parse uploaded file.');
      if (showStudio) {
        setActiveView('upload');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } finally {
      setIsUploading(false);
    }
  }, [showToast, showStudio]);

  const handlePasteData = (text: string) => {
    setUploadError(null);
    try {
      const { rows: parsed, meta } = parsePastedSpreadsheetText(text);
      setSheetsMap({ Clipboard_Data: parsed });
      setSheetsMetaMap({ Clipboard_Data: meta });
      setActiveSheet('Clipboard_Data');
      setDatasetName('Clipboard_Import.tsv');
      setIsCustomDataset(true);
      setHasLandingResult(true);
      setConfigHistory([IMPROVED_CLEANING_CONFIG]);
      setHistoryIdx(0);
      if (showStudio) setActiveView('upload');
      showToast(`Cleaned ${parsed.length} rows from clipboard.`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to parse pasted text.');
    }
  };

  const handleImportGoogleSheet = async (url: string) => {
    setUploadError(null);
    setIsUploading(true);
    try {
      const res = await fetch('/api/import/google-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to import Google Sheet.');
      const { rows: parsed, meta } = parsePastedSpreadsheetText(data.csvText);
      setSheetsMap({ Google_Sheet: parsed });
      setSheetsMetaMap({ Google_Sheet: meta });
      setActiveSheet('Google_Sheet');
      setDatasetName(data.sheetName || 'GoogleSheet.csv');
      setIsCustomDataset(true);
      setHasLandingResult(true);
      setConfigHistory([IMPROVED_CLEANING_CONFIG]);
      setHistoryIdx(0);
      if (showStudio) setActiveView('upload');
      showToast(`Cleaned ${parsed.length} rows from Google Sheets.`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to import Google Sheet.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleResetSample = () => {
    setUploadError(null);
    setSheetsMap({ Sales_2025: generateSampleRawDataset() });
    setSheetsMetaMap({});
    setActiveSheet('Sales_2025');
    setDatasetName(SAMPLE_DATASET_NAME);
    setIsCustomDataset(false);
    setHasLandingResult(true);
    setConfigHistory([IMPROVED_CLEANING_CONFIG]);
    setHistoryIdx(0);
    showToast('Loaded & cleaned sample messy workbook (45 anomalies fixed).');
  };

  const handleExportWorkbook = () => {
    exportImprovedExcelWorkbook(
      processed.rows,
      processed.audit,
      `${datasetName.replace(/\.(xlsx|xls|xlsm|csv|tsv|ods)$/i, '')}_Clean`,
      processed.changeLog
    );
    showToast('Downloaded clean .xlsx workbook (Data + Issues + Formulas).');
  };

  const handleEnterStudio = (targetView: WorkspaceView = 'dashboard') => {
    setActiveView(targetView);
    setShowStudio(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isImproved = processed.audit.remainingIssues === 0;
  const copy = UI_COPY[language];
  const currentViewMeta = copy.views[activeView];

  const commands: CommandItem[] = [
    { id: 'nav-home', label: 'Quick Cleaner Home', section: 'Guided Workflow', action: () => setShowStudio(false) },
    ...GUIDED_STEPS.map((step) => ({
      id: `nav-${step}`,
      label: copy.views[step].label,
      section: 'Guided Workflow',
      action: () => handleEnterStudio(step),
    })),
    { id: 'nav-sql', label: copy.views.sql.label, section: 'Analytics Labs', action: () => handleEnterStudio('sql') },
    { id: 'nav-numpy', label: copy.views.numpy.label, section: 'Analytics Labs', action: () => handleEnterStudio('numpy') },
    { id: 'act-clean', label: 'Run Auto Clean All', section: 'Actions', action: handleApplyAllImprovements },
    { id: 'act-raw', label: 'Compare Raw Uncleaned Data', section: 'Actions', action: handleResetToRaw },
    { id: 'act-export-xlsx', label: 'Download Clean .xlsx Workbook (Data + Issues)', section: 'Export', action: handleExportWorkbook },
    { id: 'act-export-pbids', label: 'Download Power BI .pbids File', section: 'Export', action: () => exportPbidsFile(datasetName) },
    { id: 'act-theme', label: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`, section: 'Preferences', action: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) },
    { id: 'act-lang', label: `Switch Language to ${language === 'en' ? 'Hindi (हिन्दी)' : 'English'}`, section: 'Preferences', action: () => setLanguage((l) => (l === 'en' ? 'hi' : 'en')) },
  ];

  if (!showStudio) {
    return (
      <>
        <LandingHome
          datasetName={datasetName}
          sheetNames={sheetNames}
          activeSheet={activeSheet}
          onSelectSheet={setActiveSheet}
          rawRows={rawRows}
          cleanRows={processed.rows}
          audit={processed.audit}
          changeLog={processed.changeLog}
          activeSheetMeta={sheetsMetaMap[activeSheet] ?? null}
          hasActiveResult={hasLandingResult}
          isUploading={isUploading}
          uploadError={uploadError}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onUploadFile={handleUploadFile}
          onPasteData={handlePasteData}
          onImportGoogleSheet={handleImportGoogleSheet}
          onTrySample={handleResetSample}
          onDownloadCleanWorkbook={handleExportWorkbook}
          onEnterStudio={handleEnterStudio}
        />
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={commands} />
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium bg-[#165B33] text-white shadow-xl"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-200" />
            {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#FAFAF9] dark:bg-[#090b0a] text-zinc-950 dark:text-zinc-100">
      {/* Sidebar */}
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        onReturnHome={() => setShowStudio(false)}
        datasetName={datasetName}
        audit={processed.audit}
        language={language}
        onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onUploadFile={handleUploadFile}
        onExportWorkbook={handleExportWorkbook}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Studio Top Header */}
        <header className="sticky top-0 z-20 h-16 bg-white/90 dark:bg-[#090b0a]/85 backdrop-blur-md border-b border-zinc-200 dark:border-white/[0.08] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-zinc-600 dark:text-zinc-300 hover:text-[#165B33] dark:hover:text-white rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {copy.brand} / {currentViewMeta.short}
              </div>
              <h1 className="text-sm sm:text-base font-semibold text-zinc-950 dark:text-white truncate leading-tight">
                {currentViewMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <span className="hidden lg:inline text-xs text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
              {processed.audit.outputRowCount} rows · {processed.audit.dataHealthPct.toFixed(1)}% clean
            </span>
            <div className="relative overflow-hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium text-[#165B33] dark:text-zinc-200 bg-[#EEF6F0] dark:bg-white/[0.07] border border-[#85B698] dark:border-white/[0.12] hover:bg-[#E1F0E5] dark:hover:bg-white/[0.12] transition-colors whitespace-nowrap shrink-0">
              <Upload className="w-3.5 h-3.5 shrink-0 pointer-events-none" />
              <span className="pointer-events-none">{copy.importFile}</span>
              <input
                type="file"
                onClick={(e) => {
                  e.currentTarget.value = '';
                }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    handleUploadFile(file);
                    e.target.value = '';
                  }
                }}
                title="Import Excel or CSV file"
                aria-label="Import Excel or CSV file from header"
                className="absolute inset-0 z-10 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
            <button
              type="button"
              onClick={handleExportWorkbook}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[#165B33] text-white hover:bg-[#114727] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              {copy.exportXlsx}
            </button>
          </div>
        </header>

        {/* Guided 6-Step Progress Stepper */}
        <div className="border-b border-zinc-200/80 dark:border-white/[0.06] bg-white dark:bg-white/[0.015] px-4 sm:px-6 lg:px-8 py-2.5 overflow-x-auto">
          <ol aria-label="Guided Analytics Workflow" className="flex items-center gap-1.5 max-w-[1440px] mx-auto min-w-max">
            {GUIDED_STEPS.map((step, idx) => {
              const active = activeView === step;
              return (
                <React.Fragment key={step}>
                  <li>
                    <button
                      type="button"
                      onClick={() => setActiveView(step)}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#165B33] text-white font-semibold'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-[#165B33] dark:hover:text-white hover:bg-[#EEF6F0] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {idx + 1}. {copy.views[step].short}
                    </button>
                  </li>
                  {idx < GUIDED_STEPS.length - 1 && (
                    <li aria-hidden="true" className="text-zinc-300 dark:text-zinc-700 text-xs select-none">
                      /
                    </li>
                  )}
                </React.Fragment>
              );
            })}
          </ol>
        </div>

        {/* Upload / Parsing Error Alert */}
        {uploadError && (
          <div role="alert" className="mx-4 sm:mx-6 lg:mx-8 mt-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-3 text-xs text-red-600 dark:text-red-300">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{uploadError}</span>
            </div>
            <button type="button" onClick={() => setUploadError(null)} aria-label="Dismiss error" className="p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Active Stage Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          <WorkspaceErrorBoundary onReset={handleResetSample}>
            {activeView === 'upload' && (
              <UploadStage
                datasetName={datasetName}
                sheetNames={sheetNames}
                activeSheet={activeSheet}
                onSelectSheet={setActiveSheet}
                rawRows={rawRows}
                activeSheetMeta={sheetsMetaMap[activeSheet] ?? null}
                audit={processed.audit}
                isCustomDataset={isCustomDataset}
                isUploading={isUploading}
                uploadError={uploadError}
                onUploadFile={handleUploadFile}
                onPasteData={handlePasteData}
                onImportGoogleSheet={handleImportGoogleSheet}
                onResetSample={handleResetSample}
                onNextStage={() => setActiveView('profile')}
                onOpenDashboard={() => setActiveView('dashboard')}
              />
            )}

            {activeView === 'profile' && (
              <ProfileStage
                profile={profile}
                datasetName={datasetName}
                onProceedToClean={() => setActiveView('clean')}
              />
            )}

            {activeView === 'clean' && (
              <CleanStage
                audit={processed.audit}
                cleaningConfig={cleaningConfig}
                changeLog={processed.changeLog}
                recipes={recipes}
                canUndo={historyIdx > 0}
                canRedo={historyIdx < configHistory.length - 1}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onToggleRule={handleToggleRule}
                onChangeMissingStrategy={handleChangeMissingStrategy}
                onApplyAll={handleApplyAllImprovements}
                onResetRaw={handleResetToRaw}
                onSaveRecipe={handleSaveRecipe}
                onApplyRecipe={handleApplyRecipe}
                onDeleteRecipe={handleDeleteRecipe}
                onProceedToFormulas={() => setActiveView('excel')}
              />
            )}

            {activeView === 'excel' && (
              <ExcelWorkbench
                rows={processed.rows}
                onUpdateRawCell={handleUpdateRawCell}
                onExportWorkbook={handleExportWorkbook}
              />
            )}

            {activeView === 'dashboard' && (
              <PowerBIDashboard
                rows={processed.rows}
                audit={processed.audit}
                isImproved={isImproved}
                theme={theme}
                datasetName={datasetName}
                onApplyAllImprovements={handleApplyAllImprovements}
                onResetToRaw={handleResetToRaw}
                onOpenExcelAudit={() => setActiveView('clean')}
              />
            )}

            {activeView === 'powerbi' && (
              <PowerBIExportStage
                rows={processed.rows}
                cleaningConfig={cleaningConfig}
                datasetName={datasetName}
                onExportWorkbook={handleExportWorkbook}
              />
            )}

            {activeView === 'sql' && <SqlLab cleanRows={processed.rows} rawRows={rawRows} />}

            {activeView === 'numpy' && (
              <NumpyStudio rows={processed.rows} datasetName={datasetName} theme={theme} />
            )}
          </WorkspaceErrorBoundary>
        </main>
      </div>

      {/* Ctrl+K Command Palette */}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={commands} />

      {/* Subtle Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 shadow-xl"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
          {toast}
        </div>
      )}
    </div>
  );
}
