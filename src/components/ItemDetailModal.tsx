import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Edit3,
  GitCompareArrows,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { api, formatDateTime, formatShortDate } from '../lib/api.ts';
import type { AuthUser, ClaimDTO, ItemDTO, MatchCandidate } from '../lib/types.ts';
import { ChatBox } from './ChatBox.tsx';
import { ItemMedia } from './ItemMedia.tsx';
import type { ActiveChatTarget } from './MessagesView.tsx';
import { StatusBadge } from './StatusBadge.tsx';

interface ItemDetailModalProps {
  itemId: string;
  currentUser: AuthUser;
  onClose: () => void;
  onSelectItem: (itemId: string) => void;
  onEditItem: (item: ItemDTO) => void;
  onOpenChat: (target: ActiveChatTarget) => void;
  onChanged: (toastMessage?: string) => void;
}

export function ItemDetailModal({
  itemId,
  currentUser,
  onClose,
  onSelectItem,
  onEditItem,
  onOpenChat,
  onChanged,
}: ItemDetailModalProps) {
  const [item, setItem] = useState<ItemDTO | null>(null);
  const [possibleMatches, setPossibleMatches] = useState<MatchCandidate[]>([]);
  const [claims, setClaims] = useState<ClaimDTO[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [panel, setPanel] = useState<'none' | 'chat' | 'claim' | 'confirm-delete'>('none');
  const [claimDetails, setClaimDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setPanel('none');
    setFeedback('');
    api
      .getItemDetail(itemId)
      .then((res) => {
        if (!active) return;
        setItem(res.item);
        setPossibleMatches(res.possibleMatches);
        setClaims(res.claims);
        setCanManage(res.canManage);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load item details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [itemId]);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  async function handleSubmitClaim(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    setError('');
    setBusy(true);
    try {
      const res = await api.submitClaim(item.id, claimDetails.trim());
      setClaims((prev) => [{ ...res.claim, claimantName: currentUser.fullName }, ...prev]);
      setClaimDetails('');
      setPanel('none');
      setFeedback('Verification claim submitted for review.');
      onChanged('Ownership verification claim submitted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit claim.');
    } finally {
      setBusy(false);
    }
  }

  async function handleMarkReturned() {
    if (!item) return;
    setError('');
    setBusy(true);
    try {
      const res = await api.updateItem(item.id, { status: 'Returned' });
      setItem(res.item);
      setPossibleMatches([]);
      setFeedback('Item marked as Returned.');
      onChanged('Report updated to Returned.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!item) return;
    setBusy(true);
    try {
      await api.deleteItem(item.id);
      onChanged('Report deleted.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete report.');
      setBusy(false);
    }
  }

  const isOwnReport = item?.reporterId === currentUser.userId;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#0F2138]/55 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Item details"
    >
      <div
        className="bg-white w-full max-w-4xl max-h-[90vh] rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-14 px-5 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              {item ? `${item.type === 'lost' ? 'Lost Report' : 'Found Report'}` : 'Item Details'}
            </span>
            {item && <StatusBadge status={item.status} />}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 -mr-2 text-slate-500 hover:text-[#142B4A] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 sm:p-7 space-y-6">
          {loading ? (
            <div className="py-16 text-center text-sm text-slate-500">Loading report details...</div>
          ) : !item ? (
            <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">
              {error || 'Item report could not be found.'}
            </div>
          ) : (
            <>
              {error && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {feedback && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{feedback}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                <div className="md:col-span-5">
                  <div className="aspect-[4/3] w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                    <ItemMedia
                      src={item.imagePath}
                      alt={item.title}
                      category={item.category}
                      className="w-full h-full"
                    />
                  </div>
                </div>

                <div className="md:col-span-7 flex flex-col">
                  <p className="text-xs font-semibold text-[#2563EB] mb-1">
                    {item.category}
                  </p>
                  <h2 className="text-2xl font-bold text-[#142B4A] leading-snug mb-3">
                    {item.title}
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed mb-5">
                    {item.description}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm pb-5 border-b border-slate-100">
                    <div className="flex items-start gap-2.5">
                      <MapPin className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-xs text-slate-500">Location</p>
                        <p className="font-medium text-[#142B4A]">{item.location}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <Calendar className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-xs text-slate-500">
                          {item.type === 'lost' ? 'Date Lost' : 'Date Found'}
                        </p>
                        <p className="font-medium text-[#142B4A] tabular-nums">
                          {formatShortDate(item.eventDate)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5 sm:col-span-2">
                      <User className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-xs text-slate-500">Reported By (Contact info kept private)</p>
                        <p className="font-medium text-[#142B4A]">
                          {item.reporter.fullName}
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="text-slate-600 font-normal">{item.reporter.department}</span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Primary Actions */}
                  <div className="pt-5 flex flex-wrap items-center gap-2.5">
                    {!isOwnReport && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPanel(panel === 'chat' ? 'none' : 'chat')}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors cursor-pointer"
                        >
                          <MessageSquare className="w-4 h-4" />
                          {panel === 'chat' ? 'Hide Chatbox' : 'Open Chatbox'}
                        </button>
                        {item.status !== 'Returned' && (
                          <button
                            type="button"
                            onClick={() => setPanel(panel === 'claim' ? 'none' : 'claim')}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#142B4A] text-sm font-semibold transition-colors cursor-pointer"
                          >
                            <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                            Verify &amp; Claim
                          </button>
                        )}
                      </>
                    )}

                    {canManage && (
                      <>
                        {item.status !== 'Returned' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleMarkReturned}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Mark Returned
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onEditItem(item);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#142B4A] text-xs font-semibold cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit Report
                        </button>
                        <button
                          type="button"
                          onClick={() => setPanel(panel === 'confirm-delete' ? 'none' : 'confirm-delete')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Live Embedded Chatbox */}
              {panel === 'chat' && !isOwnReport && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#142B4A]">
                      Direct Chat with {item.reporter.fullName}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenChat({
                          itemId: item.id,
                          itemTitle: item.title,
                          partnerId: item.reporterId,
                          partnerName: item.reporter.fullName,
                          partnerDepartment: item.reporter.department,
                        });
                      }}
                      className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      Expand in Chatbox
                    </button>
                  </div>
                  <ChatBox
                    itemId={item.id}
                    itemTitle={item.title}
                    partnerId={item.reporterId}
                    partnerName={item.reporter.fullName}
                    partnerDepartment={item.reporter.department}
                    currentUser={currentUser}
                    compact
                  />
                </div>
              )}

              {/* Ownership Claim Form */}
              {panel === 'claim' && (
                <form
                  onSubmit={handleSubmitClaim}
                  className="bg-blue-50/50 border border-blue-200 rounded-xl p-5 space-y-3.5"
                >
                  <h3 className="text-sm font-bold text-[#142B4A]">
                    Submit ownership verification details
                  </h3>
                  <p className="text-xs text-slate-600">
                    Describe private identifying details (contents, passcode hints, stickers, serial digits) so the reporter or campus office can confirm ownership before returning the item.
                  </p>
                  <textarea
                    rows={3}
                    value={claimDetails}
                    onChange={(e) => setClaimDetails(e.target.value)}
                    placeholder="Example: Inside the front zip pocket there is a silver keychain and a library receipt..."
                    className="w-full px-3.5 py-2 rounded-lg border border-blue-200 bg-white text-sm focus:outline-none focus:border-[#2563EB]"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPanel('none')}
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#0F2138] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {busy ? 'Submitting...' : 'Submit Claim'}
                    </button>
                  </div>
                </form>
              )}

              {panel === 'confirm-delete' && (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <p className="text-sm text-rose-900 font-medium">
                    Permanently remove this report and its linked messages?
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPanel('none')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Keep Report
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleDelete}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      {busy ? 'Deleting...' : 'Confirm Delete'}
                    </button>
                  </div>
                </div>
              )}

              {/* Possible Matches Section */}
              {possibleMatches.length > 0 && item.status !== 'Returned' && (
                <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 mb-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#142B4A]">
                      <GitCompareArrows className="w-4 h-4 text-amber-800" />
                      Possible Match Found ({possibleMatches.length})
                    </div>
                    <span className="text-xs text-amber-900">
                      Not confirmed until verified by owner
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {possibleMatches.map((m) => (
                      <div
                        key={m.matchedItemId}
                        className="bg-white border border-amber-200 rounded-lg p-3 flex flex-col gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectItem(m.matchedItemId)}
                          className="text-left group cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-xs font-semibold text-[#142B4A] group-hover:text-[#2563EB] truncate">
                              {m.matchedItem.title}
                            </span>
                            <span className="text-xs font-bold text-amber-800 tabular-nums shrink-0">
                              {m.score}% match
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">
                            {m.reasons.join(' · ')}
                          </p>
                        </button>
                        {m.matchedItem.reporterId !== currentUser.userId && (
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500 truncate">
                              {m.matchedItem.reporter.fullName}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenChat({
                                  itemId: m.matchedItemId,
                                  itemTitle: m.matchedItem.title,
                                  partnerId: m.matchedItem.reporterId,
                                  partnerName: m.matchedItem.reporter.fullName,
                                  partnerDepartment: m.matchedItem.reporter.department,
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <MessageSquare className="w-3 h-3" />
                              Chat
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Claims List (visible to owner, admin, or claimant) */}
              {claims.length > 0 && (
                <div className="pt-2">
                  <h3 className="text-sm font-bold text-[#142B4A] mb-3">
                    Verification Claims ({claims.length})
                  </h3>
                  <div className="space-y-2.5">
                    {claims.map((c) => (
                      <div
                        key={c.id}
                        className="border border-slate-200 rounded-lg p-3.5 text-sm bg-slate-50/70"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-semibold text-[#142B4A]">
                            {c.claimantName || 'Campus Student'}
                          </span>
                          <span className="text-xs font-semibold capitalize text-slate-600">
                            {c.status}
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span className="font-normal tabular-nums">{formatDateTime(c.createdAt)}</span>
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {c.verificationDetails}
                        </p>
                        {c.adminNote && (
                          <p className="text-xs text-[#2563EB] mt-1.5">Note: {c.adminNote}</p>
                        )}
                        {canManage && c.claimantId !== currentUser.userId && (
                          <div className="mt-2.5 pt-2 border-t border-slate-200/70">
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenChat({
                                  itemId: item.id,
                                  itemTitle: item.title,
                                  partnerId: c.claimantId,
                                  partnerName: c.claimantName || 'Campus Student',
                                  partnerDepartment: c.claimantDepartment,
                                });
                              }}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              Chat with {c.claimantName || 'Claimant'}
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
