import {
  Bell,
  CalendarClock,
  CheckCircle2,
  Edit3,
  KeyRound,
  MessageSquare,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type {
  ContactRequest,
  EnrichedMatch,
  ItemRecord,
  LanguageCode,
  NotificationRecord,
  PublicUser,
  RecoveryRequest,
  VerificationRequest,
} from '../../shared/types.ts';
import { api, setAuthToken } from '../lib/api.ts';
import { formatItemStatus, LANGUAGE_OPTIONS, statusColorClass } from '../lib/i18n.ts';

type DashTab =
  | 'overview'
  | 'lost'
  | 'found'
  | 'matches'
  | 'verifications'
  | 'recovery'
  | 'contact'
  | 'notifications'
  | 'profile';

interface DashboardViewProps {
  user: PublicUser;
  myItems: ItemRecord[];
  myMatches: EnrichedMatch[];
  notifications: NotificationRecord[];
  verifications: VerificationRequest[];
  recoveries: RecoveryRequest[];
  contactRequests: ContactRequest[];
  adminClaimAvailable: boolean;
  requiresAdminPasscode: boolean;
  onRefreshAll: () => Promise<void>;
  onUserUpdated: (u: PublicUser) => void;
  onEditItem: (item: ItemRecord) => void;
  onInspectMatch: (match: EnrichedMatch) => void;
  onOpenVerification: (vr: VerificationRequest) => void;
  onOpenAdmin: () => void;
  onReportNew: (type: 'lost' | 'found') => void;
}

export function DashboardView({
  user,
  myItems,
  myMatches,
  notifications,
  verifications,
  recoveries,
  contactRequests,
  adminClaimAvailable,
  requiresAdminPasscode,
  onRefreshAll,
  onUserUpdated,
  onEditItem,
  onInspectMatch,
  onOpenVerification,
  onOpenAdmin,
  onReportNew,
}: DashboardViewProps) {
  const [activeTab, setActiveTab] = useState<DashTab>('overview');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [banner, setBanner] = useState('');
  const [error, setError] = useState('');

  // Admin Claim form
  const [adminPasscode, setAdminPasscode] = useState('');

  // Profile form
  const [fullName, setFullName] = useState(user.fullName);
  const [country, setCountry] = useState(user.country);
  const [city, setCity] = useState(user.city);
  const [language, setLanguage] = useState<LanguageCode>(user.language);

  // Contact reply input state
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Real-time background dashboard refresh every 15s while dashboard is open
  useEffect(() => {
    const timer = setInterval(() => {
      onRefreshAll().catch(() => undefined);
    }, 15000);
    return () => clearInterval(timer);
  }, [onRefreshAll]);

  const myLost = myItems.filter((i) => i.type === 'lost');
  const myFound = myItems.filter((i) => i.type === 'found');
  const pendingVerifications = verifications.filter(
    (v) => v.status === 'pending_answers' || v.status === 'under_admin_review'
  );
  const recoveredCount = myItems.filter((i) => i.status === 'recovered').length;
  const unreadNotifications = notifications.filter((n) => !n.read);

  const handleRunMatch = async (itemId: string) => {
    setError('');
    setBanner('');
    setBusyId(itemId);
    try {
      const res = await api.runMatching(itemId);
      await onRefreshAll();
      setBanner(`AI Matching scan completed. ${res.matchesCount} candidate pair(s) evaluated.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRenewItem = async (itemId: string) => {
    setError('');
    setBusyId(itemId);
    try {
      await api.renewItem(itemId);
      await onRefreshAll();
      setBanner('Report renewed for another 60 days.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    setError('');
    setBusyId(itemId);
    try {
      await api.deleteItem(itemId);
      setConfirmDeleteId(null);
      await onRefreshAll();
      setBanner('Report deleted.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRecovered = async (recoveryId: string) => {
    setError('');
    setBusyId(recoveryId);
    try {
      await api.updateRecoveryStatus(recoveryId, 'recovered');
      await onRefreshAll();
      setBanner('Recovery confirmed! Item marked as Recovered.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRespondContact = async (id: string, status: 'accepted' | 'rejected') => {
    setError('');
    setBusyId(id);
    try {
      await api.respondContactRequest(id, status, replyDrafts[id] || '');
      await onRefreshAll();
      setBanner(`Contact request ${status}.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkRead = async (id: string) => {
    await api.markNotificationRead(id);
    await onRefreshAll();
  };

  const handleMarkAllRead = async () => {
    await api.markAllNotificationsRead();
    await onRefreshAll();
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBanner('');
    setBusyId('profile');
    try {
      const res = await api.updateProfile({ fullName, country, city, language });
      onUserUpdated(res.user);
      setBanner('Profile settings updated.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleClaimAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusyId('claim-admin');
    try {
      const res = await api.claimAdmin(adminPasscode);
      setAuthToken(res.token);
      onUserUpdated(res.user);
      setBanner('Administrator access activated.');
      await onRefreshAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const navItems: Array<{ id: DashTab; label: string; count?: number }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'lost', label: 'My Lost Items', count: myLost.length },
    { id: 'found', label: 'My Found Items', count: myFound.length },
    { id: 'matches', label: 'Match History', count: myMatches.length },
    { id: 'verifications', label: 'Verifications', count: verifications.length },
    { id: 'recovery', label: 'Recovery', count: recoveries.length },
    { id: 'contact', label: 'Safe Contact', count: contactRequests.length },
    { id: 'notifications', label: 'Notifications', count: unreadNotifications.length },
    { id: 'profile', label: 'Profile Settings' },
  ];

  const renderItemList = (list: ItemRecord[], emptyKind: 'lost' | 'found') => {
    if (list.length === 0) {
      return (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="font-display text-base font-semibold text-slate-900">
            No {emptyKind} items reported yet
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Create a report to enable real-time AI photo and description matching.
          </p>
          <button
            type="button"
            onClick={() => onReportNew(emptyKind)}
            className="mt-4 cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Report {emptyKind === 'lost' ? 'Lost' : 'Found'} Item
          </button>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {list.map((item) => (
          <div
            key={item.id}
            className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-4">
              {item.imageUrl && (
                <img
                  src={item.imageUrl}
                  alt={item.itemName}
                  referrerPolicy="no-referrer"
                  className="h-16 w-20 shrink-0 rounded-lg border border-slate-200 object-cover"
                />
              )}
              <div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                  <span>{item.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{item.date}</span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-semibold ${statusColorClass(item.status)}`}>
                    {formatItemStatus(item.status)}
                  </span>
                </div>
                <h3 className="mt-1 font-display text-base font-semibold text-slate-900">
                  {item.itemName}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  {item.location}, {item.city}, {item.country}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Expires: <span className="font-mono-tabular">{item.expiresAt.slice(0, 10)}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => handleRunMatch(item.id)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{busyId === item.id ? 'Scanning...' : 'Run AI Match'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleRenewItem(item.id)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                <span>Renew</span>
              </button>
              <button
                type="button"
                onClick={() => onEditItem(item)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Edit</span>
              </button>

              {confirmDeleteId === item.id ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleDeleteItem(item.id)}
                    className="cursor-pointer rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="cursor-pointer rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(item.id)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Header Bar */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
            {user.role === 'admin' ? 'Administrator Account' : 'Personal Workspace'}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
            Welcome back, {user.fullName}
          </h1>
          <p className="text-xs text-slate-500">
            {user.city}, {user.country} · {user.email}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {user.role === 'admin' && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-violet-700 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-800"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Open Admin Console</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onRefreshAll()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Row */}
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Lost Reported', value: myLost.length },
          { label: 'Found Reported', value: myFound.length },
          { label: 'Possible Matches', value: myMatches.length },
          { label: 'Pending Verification', value: pendingVerifications.length },
          { label: 'Recovered Items', value: recoveredCount },
          { label: 'Unread Alerts', value: unreadNotifications.length },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="font-mono-tabular text-2xl font-bold text-slate-900">
              {kpi.value}
            </p>
            <p className="mt-1 text-xs text-slate-500">{kpi.label}</p>
          </div>
        ))}
      </div>

      {banner && (
        <div className="mt-5 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{banner}</span>
        </div>
      )}
      {error && (
        <div className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* Workspace Split: Sidebar + Main Viewport */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <nav className="flex flex-row gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-2 lg:flex-col">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex cursor-pointer items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                  activeTab === item.id
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span>{item.label}</span>
                {typeof item.count === 'number' && (
                  <span className="font-mono-tabular text-[11px] opacity-80">
                    {item.count}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </aside>

        <div className="lg:col-span-9">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Quick Reporting
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    File a new lost or found report and run Gemini matching automatically.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onReportNew('lost')}
                      className="cursor-pointer rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Report Lost Item
                    </button>
                    <button
                      type="button"
                      onClick={() => onReportNew('found')}
                      className="cursor-pointer rounded-lg border border-violet-300 bg-violet-50 px-3.5 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-100"
                    >
                      Report Found Item
                    </button>
                  </div>
                </div>

                {user.role !== 'admin' && adminClaimAvailable && (
                  <form
                    onSubmit={handleClaimAdmin}
                    className="rounded-xl border border-slate-200 bg-white p-5"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-700">
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Administrator Setup</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {requiresAdminPasscode
                        ? 'Enter the configured ADMIN_PASSCODE to activate admin review access.'
                        : 'No administrator is registered yet. Claim first-run admin access to review verifications and manage recoveries.'}
                    </p>
                    <div className="mt-3 flex items-center gap-2">
                      {requiresAdminPasscode && (
                        <input
                          type="password"
                          required
                          value={adminPasscode}
                          onChange={(e) => setAdminPasscode(e.target.value)}
                          placeholder="Admin passcode"
                          className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                        />
                      )}
                      <button
                        type="submit"
                        disabled={busyId === 'claim-admin'}
                        className="cursor-pointer rounded-lg bg-violet-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-800"
                      >
                        {busyId === 'claim-admin' ? 'Activating...' : 'Claim Admin Access'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Recent Notifications
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('notifications')}
                    className="cursor-pointer text-xs font-semibold text-blue-700"
                  >
                    View all →
                  </button>
                </div>
                {notifications.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    No notifications yet. You will be alerted when matches or verification updates arrive.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-slate-100">
                    {notifications.slice(0, 4).map((n) => (
                      <div key={n.id} className="flex items-start justify-between gap-3 py-3">
                        <div>
                          <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                          <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                        </div>
                        <span className="font-mono-tabular shrink-0 text-[11px] text-slate-400">
                          {n.createdAt.slice(0, 10)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'lost' && renderItemList(myLost, 'lost')}
          {activeTab === 'found' && renderItemList(myFound, 'found')}

          {activeTab === 'matches' && (
            <div className="space-y-3">
              {myMatches.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
                  <p className="font-display text-base font-semibold text-slate-900">
                    No matches for your reports yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Click &ldquo;Run AI Match&rdquo; on any of your reported items or wait for new reports in your city.
                  </p>
                </div>
              ) : (
                myMatches.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold uppercase text-violet-700">
                          {m.priority} Priority
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular font-bold text-blue-700">
                          {m.overallScore}%
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{m.status.replace(/_/g, ' ')}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{m.createdAt.slice(0, 10)}</span>
                      </div>
                      <h3 className="mt-1 font-display text-base font-semibold text-slate-900">
                        {m.lostItem?.itemName} ↔ {m.foundItem?.itemName}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600">{m.explanation}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspectMatch(m)}
                      className="cursor-pointer whitespace-nowrap rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Inspect &amp; Verify
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'verifications' && (
            <div className="space-y-3">
              {verifications.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
                  <UserCheck className="mx-auto h-7 w-7 text-slate-400" />
                  <p className="mt-2 font-display text-base font-semibold text-slate-900">
                    No verification requests
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    When you initiate ownership verification from a match, your questions and review status appear here.
                  </p>
                </div>
              ) : (
                verifications.map((vr) => (
                  <div
                    key={vr.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-xs font-semibold uppercase text-violet-700">
                        Status: {vr.status.replace(/_/g, ' ')}
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        Verification Request · Match {vr.matchId}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {vr.aiConsistencyAssessment || 'Awaiting claimant answers.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenVerification(vr)}
                      className="cursor-pointer whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      {vr.status === 'pending_answers' ? 'Answer Questions' : 'View Details'}
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'recovery' && (
            <div className="space-y-3">
              {recoveries.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
                  <PackageCheck className="mx-auto h-7 w-7 text-slate-400" />
                  <p className="mt-2 font-display text-base font-semibold text-slate-900">
                    No recovery handovers active
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    After verifying ownership, request recovery handover from the Match Inspector.
                  </p>
                </div>
              ) : (
                recoveries.map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold uppercase text-blue-700">
                          Status: {rec.status.replace(/_/g, ' ')}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-slate-900">
                          Recovery Request · Item {rec.itemId}
                        </p>
                      </div>
                      {rec.status === 'approved_for_handover' && (
                        <button
                          type="button"
                          disabled={busyId === rec.id}
                          onClick={() => handleConfirmRecovered(rec.id)}
                          className="cursor-pointer rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Confirm Item Recovered
                        </button>
                      )}
                    </div>
                    <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                      <strong>Safe Handover Guidance:</strong> {rec.handoverGuidance}
                    </p>
                    {rec.adminNotes && (
                      <p className="text-xs text-slate-600">
                        Admin notes: {rec.adminNotes}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'contact' && (
            <div className="space-y-3">
              {contactRequests.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
                  <MessageSquare className="mx-auto h-7 w-7 text-slate-400" />
                  <p className="mt-2 font-display text-base font-semibold text-slate-900">
                    No safe contact requests
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Moderated messages regarding listings or matches appear here without exposing email addresses.
                  </p>
                </div>
              ) : (
                contactRequests.map((cr) => {
                  const isRecipient = cr.recipientId === user.id;
                  return (
                    <div
                      key={cr.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>
                          {isRecipient ? `From ${cr.senderName}` : `To ${cr.recipientName}`} ·{' '}
                          <strong className="uppercase text-slate-800">{cr.status}</strong>
                        </span>
                        <span className="font-mono-tabular">{cr.createdAt.slice(0, 10)}</span>
                      </div>
                      <p className="text-sm text-slate-800">{cr.initialMessage}</p>
                      {cr.replyMessage && (
                        <p className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">
                          Reply: {cr.replyMessage}
                        </p>
                      )}
                      {isRecipient && cr.status === 'pending' && (
                        <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                          <input
                            type="text"
                            value={replyDrafts[cr.id] ?? ''}
                            onChange={(e) =>
                              setReplyDrafts((p) => ({ ...p, [cr.id]: e.target.value }))
                            }
                            placeholder="Optional moderated reply (no phone/email)..."
                            className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleRespondContact(cr.id, 'accepted')}
                            className="cursor-pointer rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRespondContact(cr.id, 'rejected')}
                            className="cursor-pointer rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
                          >
                            Decline
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-blue-700" />
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Notification History
                  </h2>
                </div>
                {unreadNotifications.length > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="cursor-pointer text-xs font-semibold text-blue-700"
                  >
                    Mark all read
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No notifications recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`flex items-start justify-between gap-4 py-3.5 ${
                        n.read ? 'opacity-70' : ''
                      }`}
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-900">
                          {n.title}{' '}
                          {!n.read && (
                            <span className="text-blue-700">· Unread</span>
                          )}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                        <p className="mt-1 font-mono-tabular text-[11px] text-slate-400">
                          {new Date(n.createdAt).toLocaleString()}
                        </p>
                      </div>
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => handleMarkRead(n.id)}
                          className="cursor-pointer whitespace-nowrap text-xs font-semibold text-blue-700"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'profile' && (
            <form
              onSubmit={handleSaveProfile}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
            >
              <h2 className="font-display text-base font-semibold text-slate-900">
                Profile &amp; Language Settings
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Full name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Preferred Language
                  </label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Country</label>
                  <input
                    type="text"
                    required
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">City</label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busyId === 'profile'}
                className="cursor-pointer rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                {busyId === 'profile' ? 'Saving...' : 'Save Settings'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
