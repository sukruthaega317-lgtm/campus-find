import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Edit3, Eye, PlusCircle, Trash2 } from 'lucide-react';
import { api, formatShortDate } from '../lib/api.ts';
import { ITEM_STATUSES, type AppView, type ItemDTO } from '../lib/types.ts';
import { ItemMedia } from './ItemMedia.tsx';
import { StatusBadge } from './StatusBadge.tsx';

interface MyReportsViewProps {
  refreshKey: number;
  onSelectItem: (itemId: string) => void;
  onEditItem: (item: ItemDTO) => void;
  onNavigate: (view: AppView) => void;
  onToast: (msg: string) => void;
}

export function MyReportsView({
  refreshKey,
  onSelectItem,
  onEditItem,
  onNavigate,
  onToast,
}: MyReportsViewProps) {
  const [items, setItems] = useState<ItemDTO[]>([]);
  const [filter, setFilter] = useState<string>('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.listItems({ mine: true });
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports, refreshKey]);

  async function handleDelete(id: string) {
    try {
      await api.deleteItem(id);
      setItems((prev) => prev.filter((i) => i.id !== id));
      setConfirmDeleteId(null);
      onToast('Report deleted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete report.');
    }
  }

  const visible =
    filter === 'All' ? items : items.filter((i) => i.status === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {['All', ...ITEM_STATUSES].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                filter === st
                  ? 'bg-white text-[#142B4A] shadow-sm'
                  : 'text-slate-600 hover:text-[#142B4A]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onNavigate('report-lost')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer self-start sm:self-auto whitespace-nowrap"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          New Report
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="text-base font-bold text-[#142B4A]">
            {items.length === 0 ? 'You have not submitted any reports yet' : `No reports with status "${filter}"`}
          </p>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            {items.length === 0
              ? 'Submit a lost or found item report to track its status and possible matches here.'
              : 'Try switching status tabs to see your other reports.'}
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('report-lost')}
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
            >
              Report Lost Item
            </button>
            <button
              type="button"
              onClick={() => onNavigate('report-found')}
              className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
            >
              Report Found Item
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
          {visible.map((item) => (
            <div
              key={item.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4 hover:bg-slate-50/70 transition-colors"
            >
              <div className="w-24 h-18 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                <ItemMedia
                  src={item.imagePath}
                  alt={item.title}
                  category={item.category}
                  className="w-full h-full"
                />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <StatusBadge status={item.status} />
                  <span className="text-xs text-slate-500">
                    {item.category}
                    <span className="mx-1.5">·</span>
                    {item.location}
                    <span className="mx-1.5">·</span>
                    <span className="tabular-nums">{formatShortDate(item.eventDate)}</span>
                  </span>
                </div>
                <h3 className="text-base font-semibold text-[#142B4A] truncate">
                  {item.title}
                </h3>
                <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                  {item.description}
                </p>
              </div>

              {confirmDeleteId === item.id ? (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectItem(item.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-[#142B4A] cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditItem(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-[#142B4A] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    aria-label={`Delete ${item.title}`}
                    className="inline-flex items-center justify-center p-2 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
