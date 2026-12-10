import type {
  AuditLogRecord,
  ComplaintRecord,
  ContactRequest,
  DuplicateWarning,
  EnrichedMatch,
  FeedbackRecord,
  ItemRecord,
  ItemStatus,
  LanguageCode,
  NotificationRecord,
  PublicUser,
  RecoveryRequest,
  VerificationRequest,
} from '../../shared/types.ts';

// Keep auth token strictly in memory (never localStorage/sessionStorage)
let authToken: string | null = null;
let workspacePromise: Promise<{ token: string; user: PublicUser }> | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function rawRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  const res = await fetch(path, { ...options, headers });
  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    const errMsg =
      typeof data === 'object' && data && 'error' in data
        ? String((data as { error: string }).error)
        : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

async function ensureWorkspaceToken(): Promise<{ token: string; user: PublicUser }> {
  if (!workspacePromise) {
    workspacePromise = rawRequest<{ token: string; user: PublicUser }>('/api/auth/workspace', {
      method: 'POST',
    })
      .then((res) => {
        authToken = res.token;
        return res;
      })
      .finally(() => {
        workspacePromise = null;
      });
  }
  return workspacePromise;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (!authToken && path !== '/api/health' && path !== '/api/auth/workspace') {
    await ensureWorkspaceToken().catch(() => undefined);
  }
  return rawRequest<T>(path, options);
}

export const api = {
  health: () =>
    request<{
      ok: boolean;
      geminiConfigured: boolean;
      adminClaimAvailable: boolean;
      requiresAdminPasscode: boolean;
    }>('/api/health'),

  // Workspace / Profile
  initWorkspace: () => ensureWorkspaceToken(),

  me: () => request<{ user: PublicUser }>('/api/auth/me'),

  updateProfile: (payload: Partial<Pick<PublicUser, 'fullName' | 'country' | 'city' | 'language'>>) =>
    request<{ user: PublicUser }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  claimAdmin: (passcode?: string) =>
    request<{ token: string; user: PublicUser }>('/api/auth/claim-admin', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  // Items
  listItems: (params: Record<string, string> = {}) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v) qs.set(k, v);
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ items: ItemRecord[] }>(`/api/items${suffix}`);
  },

  checkDuplicates: (payload: {
    type: 'lost' | 'found';
    itemName: string;
    category: string;
    color: string;
    description: string;
    city: string;
    country: string;
    date: string;
  }) =>
    request<{ warnings: DuplicateWarning[] }>('/api/items/check-duplicates', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createItem: (
    type: 'lost' | 'found',
    payload: {
      itemName: string;
      category: string;
      color: string;
      brand?: string;
      description: string;
      uniqueFeatures?: string;
      privateVerificationHint?: string;
      imageDataUrl?: string;
      country: string;
      state?: string;
      city: string;
      location: string;
      lat?: number | null;
      lng?: number | null;
      date: string;
      additionalInfo?: string;
    }
  ) =>
    request<{ item: ItemRecord; matchesFound: number; aiNotice?: string }>(
      `/api/items/${type}`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  updateItem: (id: string, payload: Record<string, unknown>) =>
    request<{ item: ItemRecord }>(`/api/items/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  renewItem: (id: string) =>
    request<{ item: ItemRecord }>(`/api/items/${id}/renew`, {
      method: 'PUT',
    }),

  deleteItem: (id: string) =>
    request<{ deleted: boolean }>(`/api/items/${id}`, {
      method: 'DELETE',
    }),

  // AI & Matching
  chat: (
    messages: Array<{ role: 'user' | 'assistant'; text: string }>,
    language: LanguageCode
  ) =>
    request<{
      reply: string;
      suggestedItems: Array<{
        id: string;
        type: 'lost' | 'found';
        itemName: string;
        category: string;
        color: string;
        city: string;
        country: string;
        date: string;
      }>;
    }>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ messages, language }),
    }),

  translateItem: (payload: {
    itemName: string;
    description: string;
    uniqueFeatures: string;
    targetLanguage: LanguageCode;
  }) =>
    request<{
      translatedName: string;
      translatedDescription: string;
      translatedFeatures: string;
      language: LanguageCode;
    }>('/api/ai/translate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listMatches: (mine = false) =>
    request<{ matches: EnrichedMatch[] }>(`/api/matches${mine ? '?mine=true' : ''}`),

  runMatching: (itemId?: string) =>
    request<{ matchesCount: number }>('/api/matches/run', {
      method: 'POST',
      body: JSON.stringify(itemId ? { itemId } : {}),
    }),

  updateMatchStatus: (matchId: string, status: string) =>
    request<{ match: EnrichedMatch }>(`/api/matches/${matchId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),

  // Verification
  requestVerification: (matchId: string) =>
    request<{ verificationRequest: VerificationRequest }>('/api/verification/request', {
      method: 'POST',
      body: JSON.stringify({ matchId }),
    }),

  submitVerification: (verificationId: string, answers: string[]) =>
    request<{ verificationRequest: VerificationRequest }>('/api/verification/submit', {
      method: 'POST',
      body: JSON.stringify({ verificationId, answers }),
    }),

  listVerifications: () =>
    request<{ verificationRequests: VerificationRequest[] }>('/api/verification'),

  decideVerification: (id: string, decision: 'approved' | 'rejected', adminNotes?: string) =>
    request<{ verificationRequest: VerificationRequest }>(`/api/verification/${id}/decision`, {
      method: 'PUT',
      body: JSON.stringify({ decision, adminNotes }),
    }),

  // Notifications
  listNotifications: () =>
    request<{ notifications: NotificationRecord[]; unreadCount: number }>('/api/notifications'),

  markNotificationRead: (id: string) =>
    request<{ ok: boolean }>(`/api/notifications/${id}/read`, { method: 'PUT' }),

  markAllNotificationsRead: () =>
    request<{ ok: boolean }>('/api/notifications/read-all', { method: 'PUT' }),

  // Recovery
  requestRecovery: (itemId: string, matchId?: string) =>
    request<{ recoveryRequest: RecoveryRequest }>('/api/recovery/request', {
      method: 'POST',
      body: JSON.stringify({ itemId, matchId }),
    }),

  listRecoveries: () =>
    request<{ recoveryRequests: RecoveryRequest[] }>('/api/recovery'),

  updateRecoveryStatus: (
    id: string,
    status: 'approved_for_handover' | 'recovered' | 'rejected',
    adminNotes?: string
  ) =>
    request<{ recoveryRequest: RecoveryRequest }>(`/api/recovery/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status, adminNotes }),
    }),

  // Safe Contact Requests
  sendContactRequest: (payload: { matchId?: string; itemId: string; initialMessage: string }) =>
    request<{ contactRequest: ContactRequest }>('/api/contact-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listContactRequests: () =>
    request<{ contactRequests: ContactRequest[] }>('/api/contact-requests'),

  respondContactRequest: (
    id: string,
    status: 'accepted' | 'rejected',
    replyMessage?: string
  ) =>
    request<{ contactRequest: ContactRequest }>(`/api/contact-requests/${id}/respond`, {
      method: 'PUT',
      body: JSON.stringify({ status, replyMessage }),
    }),

  // Complaints & Feedback
  submitComplaint: (payload: { targetItemId: string; reason: string; details?: string }) =>
    request<{ complaint: ComplaintRecord }>('/api/complaints', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listComplaints: () => request<{ complaints: ComplaintRecord[] }>('/api/complaints'),

  resolveComplaint: (
    id: string,
    status: 'reviewed' | 'resolved' | 'dismissed',
    adminResolution?: string
  ) =>
    request<{ complaint: ComplaintRecord }>(`/api/complaints/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ status, adminResolution }),
    }),

  listFeedback: () => request<{ feedback: FeedbackRecord[] }>('/api/feedback'),

  submitFeedback: (rating: number, comment: string) =>
    request<{ feedback: FeedbackRecord }>('/api/feedback', {
      method: 'POST',
      body: JSON.stringify({ rating, comment }),
    }),

  moderateFeedback: (id: string, status: 'published' | 'flagged' | 'hidden') =>
    request<{ feedback: FeedbackRecord }>(`/api/feedback/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),

  // Admin
  adminDashboard: () =>
    request<{
      totals: {
        users: number;
        lostReports: number;
        foundReports: number;
        possibleMatches: number;
        recoveredItems: number;
        pendingVerifications: number;
        pendingRecoveries: number;
        openComplaints: number;
        recoverySuccessRate: number;
      };
      monthlyStats: Array<{ month: string; lost: number; found: number; recovered: number }>;
      recentAuditLogs: AuditLogRecord[];
    }>('/api/admin/dashboard'),

  adminReports: () => request<{ items: ItemRecord[] }>('/api/admin/reports'),

  adminUsers: () => request<{ users: PublicUser[] }>('/api/auth/me').then(() =>
    request<{ users: PublicUser[] }>('/api/admin/users')
  ),

  adminUpdateUser: (id: string, payload: { role?: 'user' | 'admin'; active?: boolean }) =>
    request<{ user: PublicUser }>(`/api/admin/users/${id}/role`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminUpdateItemStatus: (id: string, status: ItemStatus) =>
    request<{ item: ItemRecord }>(`/api/admin/items/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),

  adminAuditLogs: () => request<{ auditLogs: AuditLogRecord[] }>('/api/admin/audit-logs'),
};
