import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Trash2,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
import { api, formatDateTime, formatShortDate } from '../lib/api.ts';
import { ITEM_STATUSES, type AdminOverviewPayload, type ItemStatus } from '../lib/types.ts';
import { StatusBadge } from './StatusBadge.tsx';

interface AdminDashboardViewProps {
  onSelectItem: (itemId: string) => void;
  onToast: (msg: string) => void;
}

export function AdminDashboardView({ onSelectItem, onToast }: AdminDashboardViewProps) {
  const [data, setData] = useState<AdminOverviewPayload | null>(null);
  const [tab, setTab] = useState<'reports' | 'claims' | 'students'>('reports');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminOverview();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function handleStatusChange(itemId: string, status: ItemStatus) {
    try {
      await api.updateAdminItemStatus(itemId, status);
      onToast(`Report status updated to ${status}.`);
      loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update item status.');
    }
  }

  async function handleDeleteReport(itemId: string) {
    try {
      await api.deleteAdminItem(itemId);
      setConfirmDeleteId(null);
      onToast('Report removed from CampusFind.');
      loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove report.');
    }
  }

  async function handleReviewClaim(id: string, status: 'approved' | 'rejected') {
    const note =
      status === 'approved'
        ? 'Ownership details verified by CampusFind administrator.'
        : 'Verification details did not match item records.';
    try {
      await api.reviewClaim(id, status, note);
      onToast(
        status === 'approved'
          ? 'Claim approved — item marked as Returned.'
          : 'Claim marked as rejected.',
      );
      loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not review claim.');
    }
  }

  async function handleToggleStudent(id: string, active: boolean) {
    try {
      await api.toggleStudentActive(id, active);
      onToast(active ? 'Student account reactivated.' : 'Student account suspended.');
      loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update student account.');
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex items-start gap-2.5 p-5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">Admin view unavailable</p>
          <p className="mt-1">{error || 'Please sign in as an administrator.'}</p>
        </div>
      </div>
    );
  }

  const statTiles = [
    { label: 'Total Reports', value: data.stats.totalReports },
    { label: 'Registered Students', value: data.stats.totalStudents },
    { label: 'Pending Claims', value: data.stats.pendingClaims },
    { label: 'Possible Matches', value: data.stats.possibleMatches },
    { label: 'Returned Items', value: data.stats.returnedItems },
  ];

  return (
    <div className="space-y-6">
      {/* Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {statTiles.map(({ label, value }) => (
          <div key={label} className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p className="text-2xl font-bold text-[#142B4A] tabular-nums mt-2">{value}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start w-fit">
        <button
          type="button"
          onClick={() => setTab('reports')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
            tab === 'reports' ? 'bg-white text-[#142B4A] shadow-sm' : 'text-slate-600 hover:text-[#142B4A]'
          }`}
        >
          Manage Reports ({data.items.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('claims')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
            tab === 'claims' ? 'bg-white text-[#142B4A] shadow-sm' : 'text-slate-600 hover:text-[#142B4A]'
          }`}
        >
          Review Claims ({data.claims.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('students')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
            tab === 'students' ? 'bg-white text-[#142B4A] shadow-sm' : 'text-slate-600 hover:text-[#142B4A]'
          }`}
        >
          Students ({data.students.length})
        </button>
      </div>

      {tab === 'reports' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[780px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Reporter</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                    No lost or found reports have been submitted yet.
                  </td>
                </tr>
              ) : (
                data.items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#142B4A] truncate max-w-[220px]">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.category} · {item.location}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold uppercase text-slate-600">
                    {item.type}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {item.reporter.fullName}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                    {formatShortDate(item.eventDate)}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={item.status}
                      onChange={(e) => handleStatusChange(item.id, e.target.value as ItemStatus)}
                      aria-label={`Update status for ${item.title}`}
                      className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-[#142B4A] focus:outline-none focus:border-[#2563EB]"
                    >
                      {ITEM_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {confirmDeleteId === item.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded border border-slate-300 text-xs font-semibold text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteReport(item.id)}
                          className="px-2 py-1 rounded bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectItem(item.id)}
                          aria-label={`View ${item.title}`}
                          className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`Remove ${item.title}`}
                          className="p-1.5 rounded-md border border-rose-200 hover:bg-rose-50 text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'claims' && (
        <div className="space-y-3">
          {data.claims.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              No ownership verification claims submitted yet.
            </div>
          ) : (
            data.claims.map((c) => (
              <div
                key={c.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#142B4A]">
                      {c.itemTitle}
                    </span>
                    {c.itemStatus && <StatusBadge status={c.itemStatus} />}
                  </div>
                  <p className="text-xs text-slate-500">
                    Claimed by <span className="font-semibold text-slate-700">{c.claimantName}</span>
                    {c.claimantCode ? ` (${c.claimantCode})` : ''}
                    <span className="mx-1.5">·</span>
                    <span className="tabular-nums">{formatDateTime(c.createdAt)}</span>
                    <span className="mx-1.5">·</span>
                    <span className="capitalize font-semibold text-slate-700">{c.status}</span>
                  </p>
                  <p className="text-sm text-slate-700 leading-relaxed max-w-3xl">
                    {c.verificationDetails}
                  </p>
                </div>

                {c.status === 'pending' ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleReviewClaim(c.id, 'approved')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve &amp; Return
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewClaim(c.id, 'rejected')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                ) : (
                  <span className="text-xs font-semibold capitalize text-slate-500 shrink-0">
                    Reviewed: {c.status}
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'students' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[720px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Student ID</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3 text-right">Reports</th>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.students.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                    No student accounts have registered yet.
                  </td>
                </tr>
              ) : (
                data.students.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#142B4A]">{s.fullName}</p>
                    <p className="text-xs text-slate-500">{s.email}</p>
                  </td>
                  <td className="px-4 py-3 text-xs font-mono text-slate-700">{s.studentId}</td>
                  <td className="px-4 py-3 text-xs text-slate-700">{s.department}</td>
                  <td className="px-4 py-3 text-xs text-right tabular-nums font-semibold text-[#142B4A]">
                    {s.reportCount}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">
                    <span className={s.active ? 'text-emerald-700' : 'text-rose-700'}>
                      {s.active ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleStudent(s.id, !s.active)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        s.active
                          ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                          : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                      }`}
                    >
                      {s.active ? (
                        <>
                          <UserX className="w-3.5 h-3.5" />
                          Suspend
                        </>
                      ) : (
                        <>
                          <UserCheck className="w-3.5 h-3.5" />
                          Reactivate
                        </>
                      )}
                    </button>
                  </td>
                </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
