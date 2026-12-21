import {
  Activity,
  BookText,
  Code2,
  Cpu,
  Image as ImageIcon,
  LayoutDashboard,
  MessageSquare,
  Mic,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import type { NavSection } from '../types.ts';

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const GROUPS: Array<{
  title: string;
  items: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }>;
}> = [
  {
    title: 'General',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'chat', label: 'Chat Playground', icon: MessageSquare },
      { id: 'prompts', label: 'Prompt Manager', icon: BookText },
    ],
  },
  {
    title: 'Multimedia',
    items: [
      { id: 'image', label: 'Image Generator', icon: ImageIcon },
      { id: 'video', label: 'Video Generator', icon: Video },
      { id: 'audio', label: 'Audio Generator', icon: Mic },
    ],
  },
  {
    title: 'Infraestructura',
    items: [
      { id: 'gpu', label: 'GPU Providers', icon: Cpu },
      { id: 'api', label: 'API Configuration', icon: Code2 },
      { id: 'status', label: 'System Status', icon: Activity },
    ],
  },
];

export function Sidebar({ active, onSelect, mobileOpen, onCloseMobile }: SidebarProps) {
  const navContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-64">
      <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
        <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          AI Multimedia SDK
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Cerrar menú"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {GROUPS.map((group) => (
          <div key={group.title}>
            <div className="px-3 mb-2 text-xs font-medium text-slate-500">
              {group.title}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = active === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item.id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap text-left ${
                      isActive
                        ? 'bg-teal-50 text-teal-800 font-semibold'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        <div>
          <div className="px-3 mb-2 text-xs font-medium text-slate-500">
            Centro de comando
          </div>
          <a
            href="/gusty-ai-control/"
            onClick={onCloseMobile}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap text-left bg-slate-900 text-cyan-300 hover:bg-slate-800 font-semibold"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="truncate">GUSTY AI CONTROL · Cami</span>
          </a>
        </div>
      </nav>

      <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
        <div className="font-medium text-slate-700">Modo actual</div>
        <div>Memoria local · Sin Supabase</div>
        <div>Motores externos opcionales</div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen">
        {navContent}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/35"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
}
