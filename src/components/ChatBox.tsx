import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ExternalLink,
  MessageSquare,
  Send,
  Shield,
} from 'lucide-react';
import { api, formatDateTime } from '../lib/api.ts';
import type { AuthUser, MessageDTO } from '../lib/types.ts';

interface ChatBoxProps {
  itemId: string;
  itemTitle: string;
  partnerId: string;
  partnerName: string;
  partnerDepartment?: string;
  currentUser: AuthUser;
  onBack?: () => void;
  onViewItem?: (itemId: string) => void;
  onUnreadCount?: (count: number) => void;
  onMessageSent?: () => void;
  compact?: boolean;
}

const QUICK_PROMPTS = [
  'Hi! I think this might match my report.',
  'Could you confirm a small identifying detail?',
  'Where on campus can we safely meet to verify?',
];

export function ChatBox({
  itemId,
  itemTitle,
  partnerId,
  partnerName,
  partnerDepartment,
  currentUser,
  onBack,
  onViewItem,
  onUnreadCount,
  onMessageSent,
  compact = false,
}: ChatBoxProps) {
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);
  const prevCountRef = useRef(0);

  const loadThread = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await api.getItemChat(itemId, partnerId);
        setMessages(res.messages);
        if (onUnreadCount && typeof res.unreadTotal === 'number') {
          onUnreadCount(res.unreadTotal);
        }
        setError('');
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Unable to load conversation.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [itemId, partnerId, onUnreadCount],
  );

  useEffect(() => {
    prevCountRef.current = 0;
    loadThread(false);
    const interval = window.setInterval(() => {
      loadThread(true);
    }, 3500);
    return () => window.clearInterval(interval);
  }, [loadThread]);

  useEffect(() => {
    if (messages.length > prevCountRef.current) {
      endRef.current?.scrollIntoView({ behavior: prevCountRef.current === 0 ? 'auto' : 'smooth' });
    }
    prevCountRef.current = messages.length;
  }, [messages.length]);

  async function handleSend(textOverride?: string) {
    const body = (textOverride ?? draft).trim();
    if (!body || sending) return;
    setError('');
    setSending(true);
    try {
      const res = await api.sendMessage(itemId, {
        recipientId: partnerId,
        subject: `Chat: ${itemTitle}`,
        body,
      });
      setMessages((prev) => [...prev, res.message]);
      if (!textOverride) setDraft('');
      onMessageSent?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  const initials = partnerName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      className={`flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden ${
        compact ? 'h-[390px]' : 'h-[560px] lg:h-[620px]'
      }`}
    >
      {/* Chat Header */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to conversations"
              className="p-1.5 -ml-1.5 rounded-md text-slate-600 hover:bg-slate-200/70 hover:text-[#142B4A] cursor-pointer md:hidden"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="w-9 h-9 rounded-lg bg-[#142B4A] text-white text-xs font-bold flex items-center justify-center shrink-0">
            {initials || 'CF'}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#142B4A] truncate">{partnerName}</p>
            <p className="text-xs text-slate-500 truncate">
              {partnerDepartment ? `${partnerDepartment} · ` : ''}
              {itemTitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onViewItem && (
            <button
              type="button"
              onClick={() => onViewItem(itemId)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-[#142B4A] cursor-pointer whitespace-nowrap"
            >
              View Item
              <ExternalLink className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Privacy Notice */}
      <div className="px-4 py-2 bg-blue-50/60 border-b border-blue-100 flex items-center gap-2 text-[11px] text-[#142B4A] shrink-0">
        <Shield className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
        <span className="truncate">
          Private campus chat — personal phone numbers and emails stay hidden. Meet in public campus areas to verify before handoff.
        </span>
      </div>

      {/* Message List */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-white">
        {loading ? (
          <div className="h-full flex items-center justify-center text-xs text-slate-500">
            Loading conversation...
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center mb-3">
              <MessageSquare className="w-5 h-5 text-[#2563EB]" />
            </div>
            <p className="text-sm font-semibold text-[#142B4A]">
              Start a conversation with {partnerName}
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm">
              Ask clarifying questions, confirm identifying details, or coordinate a safe pickup spot on campus.
            </p>
            <div className="flex flex-wrap justify-center gap-2 mt-4">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => handleSend(prompt)}
                  disabled={sending}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 text-xs font-medium text-slate-700 hover:text-[#142B4A] transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderId === currentUser.userId;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[82%] sm:max-w-[74%] px-3.5 py-2.5 rounded-xl text-sm leading-relaxed break-words ${
                    isMine
                      ? 'bg-[#2563EB] text-white rounded-br-sm'
                      : 'bg-slate-100 text-slate-900 rounded-bl-sm'
                  }`}
                >
                  {msg.body}
                </div>
                <span className="mt-1 px-1 text-[11px] text-slate-400 tabular-nums">
                  {isMine ? 'You' : msg.senderName} · {formatDateTime(msg.createdAt)}
                </span>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="px-4 py-2 bg-rose-50 border-t border-rose-200 flex items-center gap-2 text-xs text-rose-800 shrink-0">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Composer */}
      <div className="p-3 border-t border-slate-200 bg-slate-50/70 flex items-center gap-2 shrink-0">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={`Message ${partnerName}...`}
          aria-label={`Message ${partnerName}`}
          maxLength={1500}
          className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
        />
        <button
          type="button"
          onClick={() => handleSend()}
          disabled={sending || !draft.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">{sending ? 'Sending' : 'Send'}</span>
        </button>
      </div>
    </div>
  );
}
