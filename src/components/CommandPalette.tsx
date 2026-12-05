import React from 'react';
import { Search, X } from 'lucide-react';
import type { WorkspaceView } from '../types/analytics';

export interface CommandItem {
  id: string;
  label: string;
  section: string;
  shortcut?: string;
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  commands: CommandItem[];
  onNavigate?: (view: WorkspaceView) => void;
}

export function CommandPalette({ open, onClose, commands }: CommandPaletteProps) {
  const [query, setQuery] = React.useState('');
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const filtered = commands.filter(
    (c) => !q || c.label.toLowerCase().includes(q) || c.section.toLowerCase().includes(q)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-black/65 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#111215] border border-zinc-200 dark:border-white/[0.12] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-white/[0.08]">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to workspace, run Auto Clean, toggle theme, export..."
            aria-label="Search commands"
            className="flex-1 bg-transparent text-sm text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[320px] overflow-y-auto divide-y divide-zinc-100 dark:divide-white/[0.05]">
          {filtered.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-zinc-500">
              No matching commands found.
            </div>
          ) : (
            filtered.map((cmd) => (
              <button
                key={cmd.id}
                type="button"
                onClick={() => {
                  cmd.action();
                  onClose();
                }}
                className="w-full px-5 py-3 text-left flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-white/[0.05] transition-colors"
              >
                <div>
                  <div className="text-xs font-medium text-zinc-900 dark:text-white">{cmd.label}</div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{cmd.section}</div>
                </div>
                {cmd.shortcut && (
                  <span className="font-mono text-[11px] text-zinc-400">{cmd.shortcut}</span>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
