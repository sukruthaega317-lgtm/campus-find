import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Compass,
  GitCompareArrows,
  MessageSquare,
  PlusCircle,
  SearchCheck,
} from 'lucide-react';
import { api, formatShortDate } from '../lib/api.ts';
import type { AppView, AuthUser, DashboardPayload } from '../lib/types.ts';
import { ItemCard } from './ItemCard.tsx';
import type { ActiveChatTarget } from './MessagesView.tsx';

interface DashboardViewProps {
  user: AuthUser;
  onNavigate: (view: AppView) => void;
  onSelectItem: (itemId: string) => void;
  onOpenChat: (target: ActiveChatTarget) => void;
  onUnreadCount: (count: number) => void;
}

export function DashboardView({
  user,
  onNavigate,
  onSelectItem,
  onOpenChat,
  onUnreadCount,
}: DashboardViewProps) {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api
      .getDashboard()
      .then((res) => {
        if (!active) return;
        setData(res);
        onUnreadCount(res.stats.unreadMessages);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onUnreadCount]);

  const firstName = user.fullName.split(/\s+/)[0] || user.fullName;

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-rose-50 border border-rose-200 rounded-xl p-5 flex items-start gap-3 text-sm text-rose-800">
        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">Unable to load dashboard data</p>
          <p className="mt-1">{error || 'Please refresh and try again.'}</p>
        </div>
      </div>
    );
  }

  const statCards = [
    {
      label: 'Total Lost Items',
      value: data.stats.totalLost,
      note: 'Active missing reports',
      Icon: Compass,
      accent: 'text-rose-700',
    },
    {
      label: 'Found Items',
      value: data.stats.totalFound,
      note: 'Waiting to be claimed',
      Icon: SearchCheck,
      accent: 'text-[#2563EB]',
    },
    {
      label: 'Possible Matches',
      value: data.stats.possibleMatches,
      note: 'Pending owner verification',
      Icon: GitCompareArrows,
      accent: 'text-amber-700',
    },
    {
      label: 'Returned Items',
      value: data.stats.returnedItems,
      note: 'Reunited with owners',
      Icon: CheckCircle2,
      accent: 'text-emerald-700',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1">
            {user.department}
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="font-mono">{user.studentId}</span>
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#142B4A]">
            Welcome back, {firstName}
          </h2>
          <p className="text-sm text-slate-600 mt-1.5 max-w-xl leading-relaxed">
            Track missing campus belongings, review rule-based match leads, and coordinate safe handoffs through internal messaging.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('report-lost')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#142B4A] hover:bg-[#0F2138] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4" />
            Report Lost Item
          </button>
          <button
            type="button"
            onClick={() => onNavigate('report-found')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4" />
            Report Found Item
          </button>
        </div>
      </section>

      {/* KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Campus statistics">
        {statCards.map(({ label, value, note, Icon, accent }) => (
          <div key={label} className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-medium text-slate-600">{label}</span>
              <Icon className={`w-4 h-4 shrink-0 ${accent}`} strokeWidth={1.85} />
            </div>
            <p className="text-3xl font-bold text-[#142B4A] tabular-nums leading-none">
              {value}
            </p>
            <p className="text-xs text-slate-500 mt-2">{note}</p>
          </div>
        ))}
      </section>

      {/* Smart Matching Notification Section */}
      {(data.userMatches.length > 0 || data.highlightedMatches.length > 0) && (
        <section className="bg-amber-50/60 border border-amber-200 rounded-xl p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <GitCompareArrows className="w-5 h-5 text-amber-800 shrink-0" />
              <h3 className="text-base font-bold text-[#142B4A]">
                Possible Match Found
              </h3>
            </div>
            <span className="text-xs text-amber-900 font-medium">
              Matches are suggestions only — owner verification required before return
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {data.highlightedMatches.slice(0, 2).map((pair) => (
              <div
                key={`${pair.lostItem.id}-${pair.foundItem.id}`}
                className="bg-white border border-amber-200/80 rounded-lg p-4 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-amber-800">
                    {pair.lostItem.category}
                    <span className="mx-1.5 text-slate-300">·</span>
                    <span className="tabular-nums">{pair.score}% overlap</span>
                  </span>
                  <span className="text-xs text-slate-500">{pair.lostItem.location}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => onSelectItem(pair.lostItem.id)}
                    className="text-left p-2.5 rounded-md bg-slate-50 hover:bg-blue-50/60 transition-colors cursor-pointer"
                  >
                    <span className="block font-semibold text-rose-700 mb-0.5">Lost Report</span>
                    <span className="block font-semibold text-[#142B4A] truncate">{pair.lostItem.title}</span>
                    <span className="block text-slate-500 mt-0.5 tabular-nums">
                      {formatShortDate(pair.lostItem.eventDate)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectItem(pair.foundItem.id)}
                    className="text-left p-2.5 rounded-md bg-slate-50 hover:bg-blue-50/60 transition-colors cursor-pointer"
                  >
                    <span className="block font-semibold text-[#2563EB] mb-0.5">Found Report</span>
                    <span className="block font-semibold text-[#142B4A] truncate">{pair.foundItem.title}</span>
                    <span className="block text-slate-500 mt-0.5 tabular-nums">
                      {formatShortDate(pair.foundItem.eventDate)}
                    </span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <p className="text-xs text-slate-600 truncate">
                    {pair.reasons.join(' · ')}
                  </p>
                  {(() => {
                    const targetItem =
                      pair.foundItem.reporterId !== user.userId
                        ? pair.foundItem
                        : pair.lostItem.reporterId !== user.userId
                          ? pair.lostItem
                          : null;
                    if (!targetItem) return null;
                    return (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenChat({
                            itemId: targetItem.id,
                            itemTitle: targetItem.title,
                            partnerId: targetItem.reporterId,
                            partnerName: targetItem.reporter.fullName,
                            partnerDepartment: targetItem.reporter.department,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Chat with {targetItem.reporter.fullName.split(' ')[0]}
                      </button>
                    );
                  })()}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recently Reported Items */}
      <section>
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-lg font-bold text-[#142B4A]">Recently reported items</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any report to view details, possible matches, or message the reporter.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('search')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer whitespace-nowrap shrink-0"
          >
            View all
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {data.recentItems.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-sm font-semibold text-[#142B4A]">No reports yet</p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Be the first to report a lost or found item on campus.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('report-lost')}
              className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-semibold cursor-pointer"
            >
              Report Lost Item
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {data.recentItems.map((item) => (
              <ItemCard key={item.id} item={item} onSelect={onSelectItem} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
