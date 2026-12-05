import React from 'react';
import {
  Activity,
  BarChart3,
  Database,
  Download,
  FileSpreadsheet,
  Languages,
  Moon,
  Search,
  Share2,
  Sigma,
  Sparkles,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import type { AppLanguage, DataAuditReport, ThemeMode, WorkspaceView } from '../types/analytics';
import { UI_COPY } from '../utils/i18n';

interface SidebarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onReturnHome: () => void;
  datasetName: string;
  audit: DataAuditReport;
  language: AppLanguage;
  onToggleLanguage: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenCommandPalette: () => void;
  onUploadFile: (file: File) => void;
  onExportWorkbook: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const PIPELINE_ITEMS: { id: WorkspaceView; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'upload', icon: Upload },
  { id: 'profile', icon: Activity },
  { id: 'clean', icon: Sparkles },
  { id: 'excel', icon: FileSpreadsheet },
  { id: 'dashboard', icon: BarChart3 },
  { id: 'powerbi', icon: Share2 },
];

const LAB_ITEMS: { id: WorkspaceView; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'sql', icon: Database },
  { id: 'numpy', icon: Sigma },
];

export function Sidebar({
  activeView,
  onSelectView,
  onReturnHome,
  datasetName,
  audit,
  language,
  onToggleLanguage,
  theme,
  onToggleTheme,
  onOpenCommandPalette,
  onUploadFile,
  onExportWorkbook,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const copy = UI_COPY[language];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
      onCloseMobile();
      e.target.value = '';
    }
  };

  const renderNavBtn = (id: WorkspaceView, Icon: React.ComponentType<{ className?: string }>) => {
    const isActive = activeView === id;
    const item = copy.views[id];
    return (
      <button
        key={id}
        type="button"
        onClick={() => {
          onSelectView(id);
          onCloseMobile();
        }}
        aria-current={isActive ? 'page' : undefined}
        className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#165B33] ${
          isActive
            ? 'bg-[#165B33] text-white font-semibold border border-transparent'
            : 'text-zinc-600 dark:text-zinc-400 hover:bg-[#EEF6F0] dark:hover:bg-white/[0.05] hover:text-[#165B33] dark:hover:text-zinc-100 font-medium border border-transparent'
        }`}
      >
        <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-zinc-400 dark:text-zinc-500'}`} />
        <div className="min-w-0">
          <div className="text-xs leading-tight truncate">{item.label}</div>
          <div className={`text-[11px] truncate mt-0.5 font-normal ${isActive ? 'text-emerald-100' : 'text-zinc-500 dark:text-zinc-500'}`}>
            {item.subtitle}
          </div>
        </div>
      </button>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-[#0B0D0C]/95 backdrop-blur-md border-r border-zinc-200 dark:border-white/[0.08]">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-zinc-200 dark:border-white/[0.08] shrink-0">
        <button
          type="button"
          onClick={() => {
            onReturnHome();
            onCloseMobile();
          }}
          title="Return to Quick Cleaner Home"
          className="inline-flex items-center gap-2.5 text-left whitespace-nowrap cursor-pointer"
        >
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#165B33] text-white shrink-0">
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <line x1="3" y1="9" x2="21" y2="9" />
              <line x1="9" y1="9" x2="9" y2="20" />
              <line x1="15" y1="9" x2="15" y2="20" />
            </svg>
          </span>
          <span className="font-editorial text-lg font-medium tracking-[-0.01em] text-[#165B33] dark:text-emerald-300">
            {copy.brand}
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 -mr-2 text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Command Palette Trigger */}
      <div className="px-3 pt-3">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs text-zinc-500 dark:text-zinc-400 bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/[0.08] hover:text-[#165B33] dark:hover:text-zinc-200 hover:border-[#85B698] dark:hover:border-white/[0.15] transition-colors"
        >
          <span className="inline-flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 shrink-0" />
            {copy.commandPalette}
          </span>
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="SheetSense Navigation" className="flex-1 px-3 py-3 space-y-4 overflow-y-auto">
        <div className="space-y-1">
          <div className="px-2.5 pb-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-500">
            {copy.pipelineSection}
          </div>
          {PIPELINE_ITEMS.map((item) => renderNavBtn(item.id, item.icon))}
        </div>

        <div className="space-y-1 pt-2 border-t border-zinc-200 dark:border-white/[0.07]">
          <div className="px-2.5 pb-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-500">
            {copy.labsSection}
          </div>
          {LAB_ITEMS.map((item) => renderNavBtn(item.id, item.icon))}
        </div>
      </nav>

      {/* Active Workbook + Theme/Language Footer */}
      <div className="p-4 border-t border-zinc-200 dark:border-white/[0.08] bg-[#FAFAF9] dark:bg-white/[0.02] space-y-3 shrink-0">
        <div>
          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-500">{copy.activeWorkbook}</div>
          <div className="text-xs font-semibold text-zinc-950 dark:text-white truncate mt-0.5" title={datasetName}>
            {datasetName}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
            <span>{audit.outputRowCount} rows</span>
            <span aria-hidden="true"> · </span>
            <span className={audit.remainingIssues === 0 ? 'text-[#165B33] dark:text-emerald-400 font-medium' : 'text-amber-600 dark:text-amber-400 font-medium'}>
              {audit.dataHealthPct.toFixed(1)}% clean
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="relative overflow-hidden inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-medium text-[#165B33] dark:text-zinc-200 bg-white dark:bg-white/[0.05] border border-[#85B698] dark:border-white/[0.12] rounded-lg hover:bg-[#EEF6F0] dark:hover:bg-white/[0.10] transition-colors whitespace-nowrap">
            <Upload className="w-3.5 h-3.5 shrink-0 pointer-events-none" />
            <span className="pointer-events-none">{copy.importFile}</span>
            <input
              type="file"
              onClick={(e) => {
                e.currentTarget.value = '';
              }}
              onChange={handleFileChange}
              title="Import Excel or CSV file"
              aria-label="Upload spreadsheet file"
              className="absolute inset-0 z-10 w-full h-full opacity-0 cursor-pointer"
            />
          </div>
          <button
            type="button"
            onClick={onExportWorkbook}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-semibold bg-[#165B33] text-white hover:bg-[#114727] rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            {copy.exportXlsx}
          </button>
        </div>

        {/* Theme & EN/HI Switch */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle dark and light theme"
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-zinc-600 dark:text-zinc-300 bg-white dark:bg-white/[0.04] border border-zinc-200 dark:border-white/[0.08] hover:text-[#165B33] dark:hover:text-white transition-colors whitespace-nowrap"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
          <button
            type="button"
            onClick={onToggleLanguage}
            aria-label="Switch UI language between English and Hindi"
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-zinc-600 dark:text-zinc-300 bg-white dark:bg-white/[0.04] border border-zinc-200 dark:border-white/[0.08] hover:text-[#165B33] dark:hover:text-white transition-colors whitespace-nowrap"
          >
            <Languages className="w-3.5 h-3.5" />
            {language === 'en' ? 'हिन्दी' : 'English'}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[256px] shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/65 backdrop-blur-xs" onClick={onCloseMobile} aria-hidden="true" />
          <aside className="relative z-10 w-[272px] max-w-[85vw] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
