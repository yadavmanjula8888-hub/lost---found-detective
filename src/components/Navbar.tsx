import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { LanguageCode, PublicUser } from '../../shared/types.ts';
import { UI_COPY } from '../lib/i18n.ts';

export type AppPage =
  | 'home'
  | 'search'
  | 'report-lost'
  | 'report-found'
  | 'dashboard'
  | 'admin';

interface NavbarProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage, anchor?: string) => void;
  user: PublicUser | null;
  unreadCount: number;
  language: LanguageCode;
}

export function Navbar({
  currentPage,
  onNavigate,
  user,
  unreadCount,
  language,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const t = UI_COPY[language] || UI_COPY.en;

  const handleNav = (page: AppPage, anchor?: string) => {
    setMobileOpen(false);
    onNavigate(page, anchor);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="cursor-pointer whitespace-nowrap shrink-0 text-left font-display text-lg font-bold tracking-tight text-slate-900 hover:text-blue-700 transition-colors"
        >
          Lost &amp; Found Detective
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => handleNav('home')}
            className={`cursor-pointer whitespace-nowrap shrink-0 pb-0.5 transition-colors ${
              currentPage === 'home'
                ? 'text-blue-700 border-b-2 border-blue-700'
                : 'hover:text-slate-900'
            }`}
          >
            {t.navHome}
          </button>
          <button
            type="button"
            onClick={() => handleNav('search')}
            className={`cursor-pointer whitespace-nowrap shrink-0 pb-0.5 transition-colors ${
              currentPage === 'search'
                ? 'text-blue-700 border-b-2 border-blue-700'
                : 'hover:text-slate-900'
            }`}
          >
            {t.navSearch}
          </button>
          <button
            type="button"
            onClick={() => handleNav('report-lost')}
            className={`cursor-pointer whitespace-nowrap shrink-0 pb-0.5 transition-colors ${
              currentPage === 'report-lost'
                ? 'text-blue-700 border-b-2 border-blue-700'
                : 'hover:text-slate-900'
            }`}
          >
            {t.navReportLost}
          </button>
          <button
            type="button"
            onClick={() => handleNav('report-found')}
            className={`cursor-pointer whitespace-nowrap shrink-0 pb-0.5 transition-colors ${
              currentPage === 'report-found'
                ? 'text-blue-700 border-b-2 border-blue-700'
                : 'hover:text-slate-900'
            }`}
          >
            {t.navReportFound}
          </button>
          <button
            type="button"
            onClick={() => handleNav('home', 'about-section')}
            className="cursor-pointer whitespace-nowrap shrink-0 pb-0.5 hover:text-slate-900 transition-colors"
          >
            {t.navAbout}
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() =>
              handleNav(
                user?.role === 'admin' && currentPage === 'dashboard' ? 'admin' : 'dashboard'
              )
            }
            className="hidden sm:inline-flex cursor-pointer items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
          >
            <span>{t.dashboard}</span>
            {unreadCount > 0 && (
              <span className="font-mono-tabular text-[11px] opacity-90">
                ({unreadCount})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2">
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t.navHome}
          </button>
          <button
            type="button"
            onClick={() => handleNav('search')}
            className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t.navSearch}
          </button>
          <button
            type="button"
            onClick={() => handleNav('report-lost')}
            className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t.navReportLost}
          </button>
          <button
            type="button"
            onClick={() => handleNav('report-found')}
            className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t.navReportFound}
          </button>
          <button
            type="button"
            onClick={() => handleNav('home', 'about-section')}
            className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t.navAbout}
          </button>
          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => handleNav('dashboard')}
              className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-center text-sm font-semibold text-white"
            >
              {t.dashboard} {unreadCount > 0 ? `(${unreadCount})` : ''}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
