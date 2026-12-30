import { useState } from 'react';
import {
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PlusCircle,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AppView, AuthUser } from '../lib/types.ts';
import { CampusLogo } from './CampusLogo.tsx';

interface AppShellProps {
  user: AuthUser;
  activeView: AppView;
  unreadMessages: number;
  onNavigate: (view: AppView) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const VIEW_TITLES: Record<AppView, string> = {
  dashboard: 'Dashboard',
  'report-lost': 'Report Lost Item',
  'report-found': 'Report Found Item',
  search: 'Search Items',
  'my-reports': 'My Reports',
  messages: 'Chatbox & Messages',
  admin: 'Admin Dashboard',
};

export function AppShell({
  user,
  activeView,
  unreadMessages,
  onNavigate,
  onLogout,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{
    id: AppView;
    label: string;
    Icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { id: 'report-lost', label: 'Report Lost', Icon: PlusCircle },
    { id: 'report-found', label: 'Report Found', Icon: PlusCircle },
    { id: 'search', label: 'Search Items', Icon: Search },
    { id: 'my-reports', label: 'My Reports', Icon: FileText },
    {
      id: 'messages',
      label: 'Chatbox',
      Icon: MessageSquare,
      badge: unreadMessages > 0 ? unreadMessages : undefined,
    },
  ];

  if (user.role === 'admin') {
    navItems.push({ id: 'admin', label: 'Admin Dashboard', Icon: ShieldCheck });
  }

  function handleSelect(view: AppView) {
    onNavigate(view);
    setMobileOpen(false);
  }

  const initials = user.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-[#142B4A] text-white shrink-0 sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-white/10">
          <CampusLogo inverted />
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Main navigation">
          {navItems.map(({ id, label, Icon, badge }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelect(id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#2563EB] text-white'
                    : 'text-blue-100/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" strokeWidth={1.85} />
                  <span className="truncate">{label}</span>
                </span>
                {badge !== undefined && (
                  <span className="ml-2 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums rounded bg-white/20 text-white">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10">
          <div className="flex items-center gap-3 mb-3 px-2">
            <div className="w-9 h-9 rounded-lg bg-[#2563EB]/30 border border-blue-300/30 flex items-center justify-center text-xs font-bold text-white shrink-0">
              {initials || 'CF'}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">{user.fullName}</p>
              <p className="text-xs text-blue-200/80 font-mono truncate">{user.studentId}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium text-blue-100 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F2138]/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[82vw] bg-[#142B4A] text-white flex flex-col h-full shadow-xl">
            <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
              <CampusLogo inverted />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-blue-100 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
              {navItems.map(({ id, label, Icon, badge }) => {
                const active = activeView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelect(id)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2563EB] text-white'
                        : 'text-blue-100/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      {label}
                    </span>
                    {badge !== undefined && (
                      <span className="px-1.5 py-0.5 text-[11px] font-semibold tabular-nums rounded bg-white/20">
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10">
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium bg-white/10 text-white hover:bg-white/15 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-[#142B4A] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden">
              <CampusLogo compact />
            </div>
            <h1 className="text-lg font-bold text-[#142B4A] truncate whitespace-nowrap">
              {VIEW_TITLES[activeView]}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('search')}
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-600 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              Search Campus
            </button>
            <button
              type="button"
              onClick={() => onNavigate('report-lost')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              Report Item
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-7 animate-fade-in">
          {children}
        </main>
      </div>
    </div>
  );
}
