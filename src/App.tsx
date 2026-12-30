import { useCallback, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { api, setAuthToken } from './components/lib/api.ts';
import type { AppView, AuthUser, ItemDTO } from './components/lib/types.ts';
import { AdminDashboardView } from './components/AdminDashboardView.tsx';
import { AppShell } from './components/AppShell.tsx';
import { AuthView } from './components/AuthView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { ItemDetailModal } from './components/ItemDetailModal.tsx';
import { MessagesView, type ActiveChatTarget } from './components/MessagesView.tsx';
import { MyReportsView } from './components/MyReportsView.tsx';
import { ReportFormView } from './components/ReportFormView.tsx';
import { SearchView } from './components/SearchView.tsx';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<ItemDTO | null>(null);
  const [chatTarget, setChatTarget] = useState<ActiveChatTarget | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [toast, setToast] = useState('');

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? '' : prev));
    }, 3500);
  }, []);

  const handleAuthenticated = useCallback((authed: AuthUser) => {
    setUser(authed);
    setActiveView(authed.role === 'admin' ? 'admin' : 'dashboard');
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // clear local session regardless
    }
    setAuthToken(null);
    setUser(null);
    setSelectedItemId(null);
    setEditingItem(null);
    setActiveView('dashboard');
    setUnreadMessages(0);
  }, []);

  const handleNavigate = useCallback((view: AppView) => {
    setEditingItem(null);
    setActiveView(view);
  }, []);

  const handleOpenChat = useCallback((target: ActiveChatTarget) => {
    setChatTarget(target);
    setSelectedItemId(null);
    setActiveView('messages');
  }, []);

  const handleClearChatTarget = useCallback(() => {
    setChatTarget(null);
  }, []);

  const handleEditItem = useCallback((item: ItemDTO) => {
    setEditingItem(item);
    setActiveView(item.type === 'found' ? 'report-found' : 'report-lost');
  }, []);

  const handleReportSuccess = useCallback(
    (savedItem: ItemDTO) => {
      setEditingItem(null);
      setRefreshKey((k) => k + 1);
      setActiveView('my-reports');
      showToast(`Saved report: ${savedItem.title}`);
    },
    [showToast],
  );

  if (!user) {
    return <AuthView onAuthenticated={handleAuthenticated} />;
  }

  return (
    <AppShell
      user={user}
      activeView={activeView}
      unreadMessages={unreadMessages}
      onNavigate={handleNavigate}
      onLogout={handleLogout}
    >
      {activeView === 'dashboard' && (
        <DashboardView
          key={`dash-${refreshKey}`}
          user={user}
          onNavigate={handleNavigate}
          onSelectItem={setSelectedItemId}
          onOpenChat={handleOpenChat}
          onUnreadCount={setUnreadMessages}
        />
      )}

      {activeView === 'report-lost' && (
        <ReportFormView
          key={editingItem ? `edit-${editingItem.id}` : 'new-lost'}
          type="lost"
          editingItem={editingItem}
          onSuccess={handleReportSuccess}
          onSelectItem={setSelectedItemId}
          onCancel={() => handleNavigate(editingItem ? 'my-reports' : 'dashboard')}
        />
      )}

      {activeView === 'report-found' && (
        <ReportFormView
          key={editingItem ? `edit-${editingItem.id}` : 'new-found'}
          type="found"
          editingItem={editingItem}
          onSuccess={handleReportSuccess}
          onSelectItem={setSelectedItemId}
          onCancel={() => handleNavigate(editingItem ? 'my-reports' : 'dashboard')}
        />
      )}

      {activeView === 'search' && (
        <SearchView key={`search-${refreshKey}`} onSelectItem={setSelectedItemId} />
      )}

      {activeView === 'my-reports' && (
        <MyReportsView
          refreshKey={refreshKey}
          onSelectItem={setSelectedItemId}
          onEditItem={handleEditItem}
          onNavigate={handleNavigate}
          onToast={showToast}
        />
      )}

      {activeView === 'messages' && (
        <MessagesView
          currentUser={user}
          initialTarget={chatTarget}
          onClearInitialTarget={handleClearChatTarget}
          onSelectItem={setSelectedItemId}
          onUnreadCount={setUnreadMessages}
        />
      )}

      {activeView === 'admin' && user.role === 'admin' && (
        <AdminDashboardView
          key={`admin-${refreshKey}`}
          onSelectItem={setSelectedItemId}
          onToast={showToast}
        />
      )}

      {selectedItemId && (
        <ItemDetailModal
          itemId={selectedItemId}
          currentUser={user}
          onClose={() => setSelectedItemId(null)}
          onSelectItem={setSelectedItemId}
          onEditItem={handleEditItem}
          onOpenChat={handleOpenChat}
          onChanged={(msg) => {
            setRefreshKey((k) => k + 1);
            if (msg) showToast(msg);
          }}
        />
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-[60] flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#142B4A] text-white text-sm font-medium shadow-lg animate-fade-in"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast('')}
            aria-label="Dismiss notification"
            className="ml-2 text-blue-200 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </AppShell>
  );
}
