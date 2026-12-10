import { ArrowLeft, RefreshCw, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type {
  AuditLogRecord,
  ComplaintRecord,
  EnrichedMatch,
  FeedbackRecord,
  ItemRecord,
  ItemStatus,
  PublicUser,
  RecoveryRequest,
  VerificationRequest,
} from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { formatItemStatus } from '../lib/i18n.ts';

type AdminTab =
  | 'verifications'
  | 'recoveries'
  | 'listings'
  | 'matches'
  | 'complaints'
  | 'users'
  | 'audit';

interface AdminDashboardViewProps {
  currentUser: PublicUser;
  onBackToDashboard: () => void;
  onGlobalRefresh: () => Promise<void>;
}

export function AdminDashboardView({
  currentUser,
  onBackToDashboard,
  onGlobalRefresh,
}: AdminDashboardViewProps) {
  const [tab, setTab] = useState<AdminTab>('verifications');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [totals, setTotals] = useState({
    users: 0,
    lostReports: 0,
    foundReports: 0,
    possibleMatches: 0,
    recoveredItems: 0,
    pendingVerifications: 0,
    pendingRecoveries: 0,
    openComplaints: 0,
    recoverySuccessRate: 0,
  });
  const [monthlyStats, setMonthlyStats] = useState<
    Array<{ month: string; lost: number; found: number; recovered: number }>
  >([]);
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [verifications, setVerifications] = useState<VerificationRequest[]>([]);
  const [recoveries, setRecoveries] = useState<RecoveryRequest[]>([]);
  const [matches, setMatches] = useState<EnrichedMatch[]>([]);
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [feedback, setFeedback] = useState<FeedbackRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [
        dashRes,
        reportsRes,
        usersRes,
        verRes,
        recRes,
        matchRes,
        cmpRes,
        fbRes,
        auditRes,
      ] = await Promise.all([
        api.adminDashboard(),
        api.adminReports(),
        api.adminUsers(),
        api.listVerifications(),
        api.listRecoveries(),
        api.listMatches(false),
        api.listComplaints(),
        api.listFeedback(),
        api.adminAuditLogs(),
      ]);
      setTotals(dashRes.totals);
      setMonthlyStats(dashRes.monthlyStats);
      setItems(reportsRes.items);
      setUsers(usersRes.users);
      setVerifications(verRes.verificationRequests);
      setRecoveries(recRes.recoveryRequests);
      setMatches(matchRes.matches);
      setComplaints(cmpRes.complaints);
      setFeedback(fbRes.feedback);
      setAuditLogs(auditRes.auditLogs);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  if (currentUser.role !== 'admin') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-xl border border-rose-200 bg-white p-8">
          <h1 className="font-display text-xl font-bold text-slate-900">
            Administrator Access Restricted
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Only authorized administrators can view moderation queues, audit logs, and user management controls.
          </p>
          <button
            type="button"
            onClick={onBackToDashboard}
            className="mt-5 cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const handleDecision = async (id: string, decision: 'approved' | 'rejected') => {
    setError('');
    try {
      await api.decideVerification(id, decision, notesDraft[id] || '');
      setNotice(`Verification ${decision}.`);
      await loadAdminData();
      await onGlobalRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleRecoveryUpdate = async (
    id: string,
    status: 'approved_for_handover' | 'recovered' | 'rejected'
  ) => {
    setError('');
    try {
      await api.updateRecoveryStatus(id, status, notesDraft[id] || '');
      setNotice(`Recovery request updated to ${status.replace(/_/g, ' ')}.`);
      await loadAdminData();
      await onGlobalRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleItemStatus = async (id: string, status: ItemStatus) => {
    setError('');
    try {
      await api.adminUpdateItemStatus(id, status);
      setNotice(`Listing status changed to ${formatItemStatus(status)}.`);
      await loadAdminData();
      await onGlobalRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDeleteListing = async (id: string) => {
    setError('');
    try {
      await api.deleteItem(id);
      setNotice('Inappropriate listing removed.');
      await loadAdminData();
      await onGlobalRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleGlobalMatching = async () => {
    setError('');
    try {
      const res = await api.runMatching();
      setNotice(`Global AI matching sweep completed (${res.matchesCount} evaluations).`);
      await loadAdminData();
      await onGlobalRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const maxMonthlyVal = Math.max(
    1,
    ...monthlyStats.map((m) => Math.max(m.lost, m.found, m.recovered))
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-700">
            <ShieldCheck className="h-4 w-4" />
            <span>Authorized Admin Console</span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
            Platform Governance, Analytics &amp; Verification Review
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleGlobalMatching}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Run Global AI Match</span>
          </button>
          <button
            type="button"
            onClick={loadAdminData}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>User Dashboard</span>
          </button>
        </div>
      </div>

      {/* Analytics KPIs */}
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
        {[
          { label: 'Users', val: totals.users },
          { label: 'Lost Reports', val: totals.lostReports },
          { label: 'Found Reports', val: totals.foundReports },
          { label: 'AI Matches', val: totals.possibleMatches },
          { label: 'Recovered', val: totals.recoveredItems },
          { label: 'Success Rate', val: `${totals.recoverySuccessRate}%` },
          { label: 'Pending Verify', val: totals.pendingVerifications },
          { label: 'Complaints', val: totals.openComplaints },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-3.5">
            <p className="font-mono-tabular text-xl font-bold text-slate-900">{kpi.val}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">{kpi.label}</p>
          </div>
        ))}
      </div>

      {/* Monthly Report Statistics */}
      {monthlyStats.length > 0 && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Monthly Report &amp; Recovery Statistics
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
            {monthlyStats.map((m) => (
              <div key={m.month} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <p className="font-mono-tabular text-xs font-semibold text-slate-800">
                  {m.month}
                </p>
                <div className="mt-2 space-y-1.5 text-[11px]">
                  <div>
                    <div className="flex justify-between text-slate-600">
                      <span>Lost</span>
                      <span className="font-mono-tabular">{m.lost}</span>
                    </div>
                    <div className="mt-0.5 h-1.5 rounded bg-slate-200">
                      <div
                        className="h-full rounded bg-violet-600"
                        style={{ width: `${(m.lost / maxMonthlyVal) * 100}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-600">
                      <span>Found</span>
                      <span className="font-mono-tabular">{m.found}</span>
                    </div>
                    <div className="mt-0.5 h-1.5 rounded bg-slate-200">
                      <div
                        className="h-full rounded bg-blue-600"
                        style={{ width: `${(m.found / maxMonthlyVal) * 100}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-600">
                      <span>Recovered</span>
                      <span className="font-mono-tabular">{m.recovered}</span>
                    </div>
                    <div className="mt-0.5 h-1.5 rounded bg-slate-200">
                      <div
                        className="h-full rounded bg-emerald-600"
                        style={{ width: `${(m.recovered / maxMonthlyVal) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {notice && (
        <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* Segmented Admin Tabs */}
      <div className="mt-6 flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5">
        {(
          [
            ['verifications', `Verifications (${verifications.length})`],
            ['recoveries', `Recoveries (${recoveries.length})`],
            ['listings', `Listings (${items.length})`],
            ['matches', `Matches (${matches.length})`],
            ['complaints', `Complaints (${complaints.length})`],
            ['users', `Users & Feedback (${users.length})`],
            ['audit', `Audit Logs (${auditLogs.length})`],
          ] as Array<[AdminTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`cursor-pointer whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              tab === id
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading administrative records...
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {tab === 'verifications' && (
            <>
              {verifications.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  No ownership verification requests submitted yet.
                </p>
              ) : (
                verifications.map((vr) => (
                  <div
                    key={vr.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-semibold uppercase text-violet-700">
                          {vr.status.replace(/_/g, ' ')}
                        </span>
                        <h3 className="font-display text-base font-semibold text-slate-900">
                          Claimant: {vr.requesterName} · Match {vr.matchId}
                        </h3>
                      </div>
                      <span className="font-mono-tabular text-xs text-slate-400">
                        {vr.createdAt.slice(0, 10)}
                      </span>
                    </div>

                    {vr.aiConsistencyAssessment && (
                      <div className="rounded-lg border border-indigo-100 bg-indigo-50/60 p-3 text-xs text-slate-700">
                        <strong>AI Consistency Assessment:</strong> {vr.aiConsistencyAssessment}
                        {vr.inconsistencyFlags.length > 0 && (
                          <p className="mt-1 font-medium text-amber-800">
                            Flags: {vr.inconsistencyFlags.join(' · ')}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="space-y-2">
                      {vr.questions.map((q, idx) => (
                        <div key={idx} className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
                          <p className="font-semibold text-slate-800">{q}</p>
                          <p className="mt-1 text-slate-700">
                            Answer: {vr.answers[idx] || '(Pending claimant answer)'}
                          </p>
                        </div>
                      ))}
                    </div>

                    {vr.status === 'under_admin_review' && (
                      <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                        <input
                          type="text"
                          value={notesDraft[vr.id] ?? ''}
                          onChange={(e) =>
                            setNotesDraft((p) => ({ ...p, [vr.id]: e.target.value }))
                          }
                          placeholder="Reviewer notes..."
                          className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleDecision(vr.id, 'approved')}
                          className="cursor-pointer rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Approve Ownership
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDecision(vr.id, 'rejected')}
                          className="cursor-pointer rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </>
          )}

          {tab === 'recoveries' && (
            <>
              {recoveries.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  No recovery handover requests yet.
                </p>
              ) : (
                recoveries.map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-semibold uppercase text-blue-700">
                          {rec.status.replace(/_/g, ' ')}
                        </span>
                        <h3 className="font-display text-base font-semibold text-slate-900">
                          Requester: {rec.requesterName} · Item {rec.itemId}
                        </h3>
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={notesDraft[rec.id] ?? ''}
                        onChange={(e) =>
                          setNotesDraft((p) => ({ ...p, [rec.id]: e.target.value }))
                        }
                        placeholder="Handover desk notes..."
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleRecoveryUpdate(rec.id, 'approved_for_handover')}
                        className="cursor-pointer rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white"
                      >
                        Approve Handover
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRecoveryUpdate(rec.id, 'recovered')}
                        className="cursor-pointer rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white"
                      >
                        Mark Recovered
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRecoveryUpdate(rec.id, 'rejected')}
                        className="cursor-pointer rounded-lg border border-rose-300 px-3.5 py-2 text-xs font-semibold text-rose-700"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </>
          )}

          {tab === 'listings' && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Item</th>
                    <th className="px-4 py-3 font-semibold">Type</th>
                    <th className="px-4 py-3 font-semibold">City</th>
                    <th className="px-4 py-3 font-semibold">Date</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it) => (
                    <tr key={it.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{it.itemName}</td>
                      <td className="px-4 py-3 uppercase text-slate-600">{it.type}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {it.city}, {it.country}
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-slate-500">{it.date}</td>
                      <td className="px-4 py-3">
                        <select
                          value={it.status}
                          onChange={(e) =>
                            handleItemStatus(it.id, e.target.value as ItemStatus)
                          }
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                        >
                          <option value="active">Active</option>
                          <option value="possible_match_found">Possible Match Found</option>
                          <option value="verification_pending">Verification Pending</option>
                          <option value="under_admin_review">Under Admin Review</option>
                          <option value="approved_for_handover">Approved for Handover</option>
                          <option value="recovered">Recovered</option>
                          <option value="closed">Closed</option>
                          <option value="expired">Expired</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleDeleteListing(it.id)}
                          className="inline-flex cursor-pointer items-center gap-1 text-rose-600 hover:text-rose-800"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'matches' && (
            <div className="space-y-3">
              {matches.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-xs font-semibold uppercase text-violet-700">
                      {m.priority} · {m.overallScore}% · {m.status}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {m.lostItem?.itemName} ↔ {m.foundItem?.itemName}
                    </p>
                    <p className="text-xs text-slate-500">{m.explanation}</p>
                  </div>
                  <select
                    value={m.status}
                    onChange={async (e) => {
                      await api.updateMatchStatus(m.id, e.target.value);
                      await loadAdminData();
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value="pending">Pending</option>
                    <option value="verification_requested">Verification Requested</option>
                    <option value="under_review">Under Review</option>
                    <option value="approved">Approved</option>
                    <option value="dismissed">Dismissed</option>
                  </select>
                </div>
              ))}
            </div>
          )}

          {tab === 'complaints' && (
            <div className="space-y-3">
              {complaints.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  No abuse reports or complaints filed.
                </p>
              ) : (
                complaints.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-rose-700">
                        {c.reason} · {c.status.toUpperCase()}
                      </span>
                      <span className="font-mono-tabular text-slate-400">
                        {c.createdAt.slice(0, 10)}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900">
                      Target: {c.targetItemName || c.targetItemId} (Reported by {c.reporterName})
                    </p>
                    {c.details && <p className="text-xs text-slate-600">{c.details}</p>}
                    <div className="flex flex-wrap gap-2 pt-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.resolveComplaint(c.id, 'resolved', 'Reviewed by admin.');
                          await loadAdminData();
                        }}
                        className="cursor-pointer rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Mark Resolved
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.resolveComplaint(c.id, 'dismissed', 'No policy violation.');
                          await loadAdminData();
                        }}
                        className="cursor-pointer rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'users' && (
            <div className="space-y-6">
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Name</th>
                      <th className="px-4 py-3 font-semibold">Email</th>
                      <th className="px-4 py-3 font-semibold">Location</th>
                      <th className="px-4 py-3 font-semibold">Role</th>
                      <th className="px-4 py-3 font-semibold">Account</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-3 font-medium text-slate-900">{u.fullName}</td>
                        <td className="px-4 py-3 text-slate-600">{u.email}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {u.city}, {u.country}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={u.role}
                            onChange={async (e) => {
                              await api.adminUpdateUser(u.id, {
                                role: e.target.value as 'user' | 'admin',
                              });
                              await loadAdminData();
                            }}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          >
                            <option value="user">User</option>
                            <option value="admin">Admin</option>
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={async () => {
                              await api.adminUpdateUser(u.id, { active: !u.active });
                              await loadAdminData();
                            }}
                            className={`cursor-pointer rounded px-2.5 py-1 text-xs font-semibold ${
                              u.active
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {u.active ? 'Active' : 'Suspended'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  User Feedback Moderation
                </h3>
                <div className="mt-3 space-y-2.5">
                  {feedback.map((fb) => (
                    <div
                      key={fb.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-100 p-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          {fb.userName} · Rating {fb.rating}/5 ({fb.status})
                        </p>
                        <p className="mt-0.5 text-slate-600">{fb.comment}</p>
                      </div>
                      <select
                        value={fb.status}
                        onChange={async (e) => {
                          await api.moderateFeedback(
                            fb.id,
                            e.target.value as 'published' | 'flagged' | 'hidden'
                          );
                          await loadAdminData();
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                      >
                        <option value="published">Published</option>
                        <option value="flagged">Flagged</option>
                        <option value="hidden">Hidden</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'audit' && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              {auditLogs.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  No administrative audit actions recorded yet.
                </p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Timestamp</th>
                      <th className="px-4 py-3 font-semibold">Actor</th>
                      <th className="px-4 py-3 font-semibold">Action</th>
                      <th className="px-4 py-3 font-semibold">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-3 font-mono-tabular text-slate-500">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-slate-800">{log.actorEmail}</td>
                        <td className="px-4 py-3 font-semibold text-violet-700">{log.action}</td>
                        <td className="px-4 py-3 text-slate-600">{log.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
