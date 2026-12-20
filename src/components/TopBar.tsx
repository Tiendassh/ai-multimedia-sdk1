import { LogOut, Menu } from 'lucide-react';
import type { NavSection } from '../types.ts';

const SECTION_LABELS: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  chat: 'Chat Playground',
  prompts: 'Prompt Manager',
  image: 'Image Generator',
  video: 'Video Generator',
  audio: 'Audio Generator',
  gpu: 'GPU Providers',
  api: 'API Configuration',
  status: 'System Status',
};

interface TopBarProps {
  section: NavSection;
  onOpenMobile: () => void;
  onLogout: () => void;
}

export function TopBar({ section, onOpenMobile, onLogout }: TopBarProps) {
  return (
    <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Abrir navegación"
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-slate-500 whitespace-nowrap shrink-0">
            Consola
          </span>
          <span className="hidden sm:inline text-slate-300" aria-hidden="true">
            /
          </span>
          <h1 className="font-semibold text-slate-900 truncate whitespace-nowrap">
            {SECTION_LABELS[section]}
          </h1>
        </div>
      </div>

      <button
        type="button"
        onClick={onLogout}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
      >
        <LogOut className="w-3.5 h-3.5" />
        <span>Cerrar sesión</span>
      </button>
    </header>
  );
}
