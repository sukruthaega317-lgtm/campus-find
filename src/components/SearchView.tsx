import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, RotateCcw, Search } from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  CAMPUS_LOCATIONS,
  ITEM_CATEGORIES,
  ITEM_STATUSES,
  type ItemDTO,
} from '../lib/types.ts';
import { ItemCard } from './ItemCard.tsx';

interface SearchViewProps {
  onSelectItem: (itemId: string) => void;
}

export function SearchView({ onSelectItem }: SearchViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [location, setLocation] = useState('All');
  const [status, setStatus] = useState('All');
  const [type, setType] = useState<'all' | 'lost' | 'found'>('all');
  const [dateFrom, setDateFrom] = useState('');

  const [items, setItems] = useState<ItemDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.listItems({
        q: query.trim(),
        category,
        location,
        status,
        type,
        dateFrom,
      });
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setLoading(false);
    }
  }, [query, category, location, status, type, dateFrom]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchItems();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchItems]);

  function resetFilters() {
    setQuery('');
    setCategory('All');
    setLocation('All');
    setStatus('All');
    setType('all');
    setDateFrom('');
  }

  const hasFilters =
    query !== '' ||
    category !== 'All' ||
    location !== 'All' ||
    status !== 'All' ||
    type !== 'all' ||
    dateFrom !== '';

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by item name, keyword, location, or reporter..."
              aria-label="Search campus reports"
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start shrink-0">
            {(['all', 'lost', 'found'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setType(tab)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors capitalize cursor-pointer whitespace-nowrap ${
                  type === tab
                    ? 'bg-white text-[#142B4A] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === 'all' ? 'All' : tab}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#2563EB]"
          >
            <option value="All">All Categories</option>
            {ITEM_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            aria-label="Filter by campus location"
            className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#2563EB]"
          >
            <option value="All">All Locations</option>
            {CAMPUS_LOCATIONS.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Filter by status"
            className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#2563EB]"
          >
            <option value="All">All Statuses</option>
            {ITEM_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Reported on or after date"
            className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 tabular-nums focus:outline-none focus:border-[#2563EB]"
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-slate-600">
          {loading ? 'Searching campus reports...' : (
            <>
              Showing <span className="font-semibold text-[#142B4A] tabular-nums">{items.length}</span>{' '}
              {items.length === 1 ? 'report' : 'reports'}
            </>
          )}
        </p>
        {hasFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Clear filters
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="text-base font-bold text-[#142B4A]">
            {hasFilters ? 'No matching items found' : 'No items reported yet'}
          </p>
          <p className="text-sm text-slate-500 mt-1 mb-4">
            {hasFilters
              ? 'Try clearing a filter or broadening your search keywords.'
              : 'Items will appear here as soon as someone submits a lost or found report.'}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-semibold cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((item) => (
            <ItemCard key={item.id} item={item} onSelect={onSelectItem} />
          ))}
        </div>
      )}
    </div>
  );
}
