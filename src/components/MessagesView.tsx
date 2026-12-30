import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, MessageSquare } from 'lucide-react';
import { api, formatDateTime } from '../lib/api.ts';
import type { AuthUser, ChatThreadDTO } from '../lib/types.ts';
import { ChatBox } from './ChatBox.tsx';
import { ItemMedia } from './ItemMedia.tsx';

export interface ActiveChatTarget {
  itemId: string;
  itemTitle: string;
  partnerId: string;
  partnerName: string;
  partnerDepartment?: string;
}

interface MessagesViewProps {
  currentUser: AuthUser;
  initialTarget?: ActiveChatTarget | null;
  onSelectItem: (itemId: string) => void;
  onUnreadCount: (count: number) => void;
  onClearInitialTarget?: () => void;
}

export function MessagesView({
  currentUser,
  initialTarget,
  onSelectItem,
  onUnreadCount,
  onClearInitialTarget,
}: MessagesViewProps) {
  const [threads, setThreads] = useState<ChatThreadDTO[]>([]);
  const [selected, setSelected] = useState<ActiveChatTarget | null>(initialTarget ?? null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadThreads = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await api.getChatThreads();
        setThreads(res.threads);
        const totalUnread = res.threads.reduce((sum, t) => sum + t.unreadCount, 0);
        onUnreadCount(totalUnread);
        setError('');
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Unable to load conversations.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [onUnreadCount],
  );

  useEffect(() => {
    if (initialTarget) {
      setSelected(initialTarget);
      onClearInitialTarget?.();
    }
  }, [initialTarget, onClearInitialTarget]);

  useEffect(() => {
    loadThreads(false);
    const interval = window.setInterval(() => {
      loadThreads(true);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [loadThreads]);

  // Auto-select first thread on desktop when nothing is selected
  useEffect(() => {
    if (!selected && threads.length > 0 && window.innerWidth >= 768) {
      const first = threads[0];
      setSelected({
        itemId: first.itemId,
        itemTitle: first.itemTitle,
        partnerId: first.partnerId,
        partnerName: first.partnerName,
        partnerDepartment: first.partnerDepartment,
      });
    }
  }, [selected, threads]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#142B4A]">Conversations &amp; Chatbox</h2>
        <p className="text-sm text-slate-600 mt-1">
          Continue conversations with students who lost or found matching items without sharing personal phone numbers.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          <div className="md:col-span-4 h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="md:col-span-8 h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      ) : threads.length === 0 && !selected ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center mx-auto mb-3">
            <MessageSquare className="w-6 h-6 text-[#2563EB]" />
          </div>
          <p className="text-base font-bold text-[#142B4A]">No conversations yet</p>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            When someone finds a matching item or clicks <span className="font-semibold text-slate-700">Open Chatbox</span> on a report, your live conversation thread will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
          {/* Thread List */}
          <aside
            className={`md:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col max-h-[620px] ${
              selected ? 'hidden md:flex' : 'flex'
            }`}
          >
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#142B4A]">
                Active Chats ({threads.length})
              </span>
            </div>

            <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
              {threads.map((thread) => {
                const isSelected =
                  selected?.itemId === thread.itemId &&
                  selected?.partnerId === thread.partnerId;
                return (
                  <button
                    key={thread.threadKey}
                    type="button"
                    onClick={() =>
                      setSelected({
                        itemId: thread.itemId,
                        itemTitle: thread.itemTitle,
                        partnerId: thread.partnerId,
                        partnerName: thread.partnerName,
                        partnerDepartment: thread.partnerDepartment,
                      })
                    }
                    className={`w-full text-left p-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/80'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                      <ItemMedia
                        src={thread.itemImagePath}
                        alt={thread.itemTitle}
                        category="Other"
                        className="w-full h-full"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#142B4A] truncate">
                          {thread.partnerName}
                        </p>
                        {thread.unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-[#2563EB] text-white tabular-nums shrink-0">
                            {thread.unreadCount}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-medium text-[#2563EB] truncate">
                        {thread.itemTitle}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {thread.lastSenderId === currentUser.userId ? 'You: ' : ''}
                        {thread.lastMessage}
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                        {formatDateTime(thread.lastTimestamp)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Active Chatbox */}
          <div className={`md:col-span-8 ${selected ? 'block' : 'hidden md:block'}`}>
            {selected ? (
              <ChatBox
                key={`${selected.itemId}::${selected.partnerId}`}
                itemId={selected.itemId}
                itemTitle={selected.itemTitle}
                partnerId={selected.partnerId}
                partnerName={selected.partnerName}
                partnerDepartment={selected.partnerDepartment}
                currentUser={currentUser}
                onBack={() => setSelected(null)}
                onViewItem={onSelectItem}
                onUnreadCount={onUnreadCount}
                onMessageSent={() => loadThreads(true)}
              />
            ) : (
              <div className="h-[560px] bg-white border border-slate-200 rounded-xl flex items-center justify-center text-sm text-slate-500">
                Select a conversation on the left to open the chatbox.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
