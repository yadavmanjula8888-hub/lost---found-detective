import { RotateCcw, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  ITEM_CATEGORIES,
  type EnrichedMatch,
  type ItemRecord,
  type LanguageCode,
} from '../../shared/types.ts';
import { UI_COPY } from '../lib/i18n.ts';
import { ItemCard } from './ItemCard.tsx';

interface SearchViewProps {
  items: ItemRecord[];
  matches: EnrichedMatch[];
  language: LanguageCode;
  onInspectItem: (item: ItemRecord) => void;
  onInspectMatch: (match: EnrichedMatch) => void;
  onReportAbuse: (item: ItemRecord) => void;
}

export function SearchView({
  items,
  matches,
  language,
  onInspectItem,
  onInspectMatch,
  onReportAbuse,
}: SearchViewProps) {
  const t = UI_COPY[language] || UI_COPY.en;

  const [viewMode, setViewMode] = useState<'listings' | 'matches'>('listings');
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'lost' | 'found'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [countryFilter, setCountryFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [colorFilter, setColorFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'name'>('newest');
  const [showFilters, setShowFilters] = useState(true);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (
        countryFilter.trim() &&
        !item.country.toLowerCase().includes(countryFilter.trim().toLowerCase())
      ) {
        return false;
      }
      if (
        cityFilter.trim() &&
        !item.city.toLowerCase().includes(cityFilter.trim().toLowerCase())
      ) {
        return false;
      }
      if (
        colorFilter.trim() &&
        !item.color.toLowerCase().includes(colorFilter.trim().toLowerCase())
      ) {
        return false;
      }
      if (dateFrom && item.date < dateFrom) return false;
      if (q) {
        const hay = `${item.itemName} ${item.category} ${item.color} ${item.brand} ${item.description} ${item.uniqueFeatures} ${item.country} ${item.state} ${item.city} ${item.location}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'oldest') {
      return [...list].sort((a, b) => a.date.localeCompare(b.date));
    }
    if (sortBy === 'name') {
      return [...list].sort((a, b) => a.itemName.localeCompare(b.itemName));
    }
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [
    items,
    query,
    typeFilter,
    categoryFilter,
    countryFilter,
    cityFilter,
    colorFilter,
    dateFrom,
    sortBy,
  ]);

  const resetFilters = () => {
    setQuery('');
    setTypeFilter('all');
    setCategoryFilter('all');
    setCountryFilter('');
    setCityFilter('');
    setColorFilter('');
    setDateFrom('');
    setSortBy('newest');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            Global Search &amp; AI Match Directory
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Filter active lost and found reports worldwide or inspect AI-scored candidate matches.
          </p>
        </div>

        {/* Segmented Mode Control */}
        <div className="flex items-center gap-1 self-start rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setViewMode('listings')}
            className={`cursor-pointer whitespace-nowrap rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              viewMode === 'listings'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Reports ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('matches')}
            className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              viewMode === 'matches'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>AI Matches ({matches.length})</span>
          </button>
        </div>
      </div>

      {viewMode === 'listings' ? (
        <div className="mt-6 space-y-6">
          {/* Search Bar & Type Segmented Filter */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {(['all', 'lost', 'found'] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setTypeFilter(kind)}
                    className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                      typeFilter === kind
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {kind === 'all' ? 'All Types' : kind}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowFilters((p) => !p)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Filters</span>
              </button>

              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {showFilters && (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
              <div>
                <label className="block text-xs font-medium text-slate-600">Category</label>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                >
                  <option value="all">All Categories</option>
                  {ITEM_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Country</label>
                <input
                  type="text"
                  value={countryFilter}
                  onChange={(e) => setCountryFilter(e.target.value)}
                  placeholder="e.g. India, UK"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">City</label>
                <input
                  type="text"
                  value={cityFilter}
                  onChange={(e) => setCityFilter(e.target.value)}
                  placeholder="e.g. Hyderabad"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Color</label>
                <input
                  type="text"
                  value={colorFilter}
                  onChange={(e) => setColorFilter(e.target.value)}
                  placeholder="e.g. Blue, Black"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">From Date</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Sort By</label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'name')}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                >
                  <option value="newest">Newest Reported</option>
                  <option value="oldest">Oldest Date</option>
                  <option value="name">Item Name (A–Z)</option>
                </select>
              </div>
            </div>
          )}

          <div className="text-xs font-medium text-slate-500">
            Showing <span className="font-mono-tabular font-semibold text-slate-900">{filteredItems.length}</span> matching reports
          </div>

          {filteredItems.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
              <p className="font-display text-base font-semibold text-slate-900">
                No reports match your current filters
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Try broadening your city, color, or date filters to view more global reports.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filteredItems.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  language={language}
                  onInspect={onInspectItem}
                  onReportAbuse={onReportAbuse}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {matches.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
              <p className="font-display text-base font-semibold text-slate-900">
                No possible matches generated yet
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Submit a lost or found item report to trigger real-time AI image and description matching.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {matches.map((match) => (
                <div
                  key={match.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-semibold uppercase ${
                          match.priority === 'high'
                            ? 'text-emerald-700'
                            : match.priority === 'review'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {match.priority} Priority Match · {match.status.replace(/_/g, ' ')}
                      </span>
                      <span className="font-mono-tabular text-base font-bold text-blue-700">
                        {match.overallScore}/100
                      </span>
                    </div>

                    <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
                      {match.lostItem?.itemName} ↔ {match.foundItem?.itemName}
                    </h3>

                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {match.explanation}
                    </p>

                    <div className="mt-4 grid grid-cols-4 gap-2 border-t border-slate-100 pt-3 text-center">
                      <div>
                        <p className="font-mono-tabular text-sm font-semibold text-slate-900">
                          {match.imageScore}%
                        </p>
                        <p className="text-[11px] text-slate-500">Image (40%)</p>
                      </div>
                      <div>
                        <p className="font-mono-tabular text-sm font-semibold text-slate-900">
                          {match.descriptionScore}%
                        </p>
                        <p className="text-[11px] text-slate-500">Text (30%)</p>
                      </div>
                      <div>
                        <p className="font-mono-tabular text-sm font-semibold text-slate-900">
                          {match.locationScore}%
                        </p>
                        <p className="text-[11px] text-slate-500">Location (20%)</p>
                      </div>
                      <div>
                        <p className="font-mono-tabular text-sm font-semibold text-slate-900">
                          {match.dateScore}%
                        </p>
                        <p className="text-[11px] text-slate-500">Date (10%)</p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                    <span className="text-xs text-slate-500">
                      {match.lostItem?.city}, {match.lostItem?.country}
                    </span>
                    <button
                      type="button"
                      onClick={() => onInspectMatch(match)}
                      className="cursor-pointer text-xs font-semibold text-blue-700 hover:text-blue-800"
                    >
                      Inspect Comparison &amp; Verify →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
