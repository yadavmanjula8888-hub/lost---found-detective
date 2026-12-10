import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type {
  ContactRequest,
  EnrichedMatch,
  FeedbackRecord,
  ItemRecord,
  LanguageCode,
  NotificationRecord,
  PublicUser,
  RecoveryRequest,
  VerificationRequest,
} from '../shared/types.ts';
import { AdminDashboardView } from './components/AdminDashboardView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { DetectiveChatBox } from './components/DetectiveChatBox.tsx';
import { HomeView } from './components/HomeView.tsx';
import { ItemDetailModal } from './components/ItemDetailModal.tsx';
import { MatchInspectorModal } from './components/MatchInspectorModal.tsx';
import { Navbar, type AppPage } from './components/Navbar.tsx';
import { ReportFormView } from './components/ReportFormView.tsx';
import { SearchView } from './components/SearchView.tsx';
import { VerificationModal } from './components/VerificationModal.tsx';
import { api, setAuthToken } from './lib/api.ts';

export default function App() {
  const [page, setPage] = useState<AppPage>('home');
  const [user, setUser] = useState<PublicUser | null>(null);
  const [language, setLanguage] = useState<LanguageCode>('en');

  const [geminiConfigured, setGeminiConfigured] = useState(true);
  const [adminClaimAvailable, setAdminClaimAvailable] = useState(false);
  const [requiresAdminPasscode, setRequiresAdminPasscode] = useState(false);

  const [items, setItems] = useState<ItemRecord[]>([]);
  const [myItems, setMyItems] = useState<ItemRecord[]>([]);
  const [matches, setMatches] = useState<EnrichedMatch[]>([]);
  const [myMatches, setMyMatches] = useState<EnrichedMatch[]>([]);
  const [feedback, setFeedback] = useState<FeedbackRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [verifications, setVerifications] = useState<VerificationRequest[]>([]);
  const [recoveries, setRecoveries] = useState<RecoveryRequest[]>([]);
  const [contactRequests, setContactRequests] = useState<ContactRequest[]>([]);

  // Interactive modals & banners
  const [editingItem, setEditingItem] = useState<ItemRecord | null>(null);
  const [inspectedItem, setInspectedItem] = useState<ItemRecord | null>(null);
  const [inspectedMatch, setInspectedMatch] = useState<EnrichedMatch | null>(null);
  const [activeVerification, setActiveVerification] = useState<VerificationRequest | null>(
    null
  );
  const [toast, setToast] = useState<string>('');

  const loadPublicData = useCallback(async () => {
    const [healthRes, itemsRes, matchesRes, fbRes] = await Promise.all([
      api.health(),
      api.listItems(),
      api.listMatches(false),
      api.listFeedback(),
    ]);
    setGeminiConfigured(healthRes.geminiConfigured);
    setAdminClaimAvailable(healthRes.adminClaimAvailable);
    setRequiresAdminPasscode(healthRes.requiresAdminPasscode);
    setItems(itemsRes.items);
    setMatches(matchesRes.matches);
    setFeedback(fbRes.feedback);
  }, []);

  const loadUserWorkspace = useCallback(async (activeUser: PublicUser | null) => {
    if (!activeUser) {
      setMyItems([]);
      setMyMatches([]);
      setNotifications([]);
      setUnreadCount(0);
      setVerifications([]);
      setRecoveries([]);
      setContactRequests([]);
      return;
    }

    const [myItemsRes, myMatchesRes, notifRes, verRes, recRes, contactRes] =
      await Promise.all([
        api.listItems({ mine: 'true' }),
        api.listMatches(true),
        api.listNotifications(),
        api.listVerifications(),
        api.listRecoveries(),
        api.listContactRequests(),
      ]);
    setMyItems(myItemsRes.items);
    setMyMatches(myMatchesRes.matches);
    setNotifications(notifRes.notifications);
    setUnreadCount(notifRes.unreadCount);
    setVerifications(verRes.verificationRequests);
    setRecoveries(recRes.recoveryRequests);
    setContactRequests(contactRes.contactRequests);
  }, []);

  const refreshAll = useCallback(async () => {
    await loadPublicData();
    await loadUserWorkspace(user);
  }, [loadPublicData, loadUserWorkspace, user]);

  useEffect(() => {
    (async () => {
      try {
        const ws = await api.initWorkspace();
        setAuthToken(ws.token);
        setUser(ws.user);
        setLanguage(ws.user.language || 'en');
        await Promise.all([loadPublicData(), loadUserWorkspace(ws.user)]);
      } catch {
        await loadPublicData().catch(() => undefined);
      }
    })();
  }, [loadPublicData, loadUserWorkspace]);

  const handleNavigate = (nextPage: AppPage, anchor?: string) => {
    setEditingItem(null);
    setPage(nextPage);
    if (anchor) {
      setTimeout(() => {
        document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleReportSuccess = async (
    item: ItemRecord,
    matchesFound: number,
    aiNotice?: string
  ) => {
    setEditingItem(null);
    await refreshAll();
    const matchMsg =
      matchesFound > 0
        ? ` Real-time AI matching found ${matchesFound} possible match(es)!`
        : '';
    const extra = aiNotice ? ` (${aiNotice})` : '';
    setToast(
      `${item.type === 'lost' ? 'Lost' : 'Found'} report "${item.itemName}" saved.${matchMsg}${extra}`
    );
    setPage('dashboard');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar
        currentPage={page}
        onNavigate={handleNavigate}
        user={user}
        unreadCount={unreadCount}
        language={language}
      />

      {/* Missing Gemini API Key explicit banner (if unconfigured on server) */}
      {!geminiConfigured && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs text-amber-900">
          <AlertCircle className="mr-1.5 inline h-3.5 w-3.5 text-amber-700" />
          <strong>Gemini AI Notice:</strong> <code>GEMINI_API_KEY</code> is not configured in Secrets. Location, date, and keyword checks remain active, while multimodal image analysis and AI translation require a Gemini API key.
        </div>
      )}

      {/* Global Action Toast */}
      {toast && (
        <div className="mx-auto mt-4 max-w-4xl px-4">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>{toast}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast('')}
              className="cursor-pointer rounded p-1 text-emerald-700 hover:bg-emerald-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <main>
        {page === 'home' && (
          <HomeView
            items={items}
            matches={matches}
            feedback={feedback}
            language={language}
            onLanguageChange={setLanguage}
            onNavigate={handleNavigate}
            onInspectItem={setInspectedItem}
            onInspectMatch={setInspectedMatch}
            onReportAbuse={setInspectedItem}
            onFeedbackAdded={(fb) => setFeedback((prev) => [fb, ...prev])}
          />
        )}

        {page === 'search' && (
          <SearchView
            items={items}
            matches={matches}
            language={language}
            onInspectItem={setInspectedItem}
            onInspectMatch={setInspectedMatch}
            onReportAbuse={setInspectedItem}
          />
        )}

        {(page === 'report-lost' || page === 'report-found') && (
          <ReportFormView
            mode={page === 'report-found' ? 'found' : 'lost'}
            editingItem={editingItem}
            user={user}
            onSuccess={handleReportSuccess}
            onCancel={editingItem ? () => setPage('dashboard') : undefined}
          />
        )}

        {page === 'dashboard' &&
          (user ? (
            <DashboardView
              user={user}
              myItems={myItems}
              myMatches={myMatches}
              notifications={notifications}
              verifications={verifications}
              recoveries={recoveries}
              contactRequests={contactRequests}
              adminClaimAvailable={adminClaimAvailable}
              requiresAdminPasscode={requiresAdminPasscode}
              onRefreshAll={refreshAll}
              onUserUpdated={setUser}
              onEditItem={(item) => {
                setEditingItem(item);
                setPage(item.type === 'lost' ? 'report-lost' : 'report-found');
              }}
              onInspectMatch={setInspectedMatch}
              onOpenVerification={setActiveVerification}
              onOpenAdmin={() => setPage('admin')}
              onReportNew={(type) => {
                setEditingItem(null);
                setPage(type === 'lost' ? 'report-lost' : 'report-found');
              }}
            />
          ) : (
            <div className="mx-auto max-w-2xl px-4 py-16 text-center text-sm text-slate-500">
              Loading workspace...
            </div>
          ))}

        {page === 'admin' && user && (
          <AdminDashboardView
            currentUser={user}
            onBackToDashboard={() => setPage('dashboard')}
            onGlobalRefresh={refreshAll}
          />
        )}
      </main>

      <ItemDetailModal
        item={inspectedItem}
        user={user}
        onClose={() => setInspectedItem(null)}
        onActionFeedback={(msg) => setToast(msg)}
      />

      <MatchInspectorModal
        match={inspectedMatch}
        user={user}
        onClose={() => setInspectedMatch(null)}
        onVerificationStarted={async (vr) => {
          setInspectedMatch(null);
          setActiveVerification(vr);
          await refreshAll();
        }}
        onActionSuccess={async (msg) => {
          setToast(msg);
          await refreshAll();
        }}
      />

      <VerificationModal
        verification={activeVerification}
        onClose={() => setActiveVerification(null)}
        onSubmitted={async (updated) => {
          setActiveVerification(updated);
          setToast('Verification answers submitted for authorized human review.');
          await refreshAll();
        }}
      />

      <DetectiveChatBox
        items={items}
        language={language}
        geminiConfigured={geminiConfigured}
        onInspectItem={setInspectedItem}
        onNavigate={handleNavigate}
      />
    </div>
  );
}
