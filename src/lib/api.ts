import type {
  AdminOverviewPayload,
  AuthUser,
  ChatThreadDTO,
  ClaimDTO,
  DashboardPayload,
  ItemCategory,
  ItemDTO,
  ItemStatus,
  MatchCandidate,
  MessageDTO,
  PublicReporter,
  ReportType,
} from './types.ts';

// Session token is held strictly in JS memory (never written to localStorage or sessionStorage).
let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;
  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function request<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const message =
      typeof payload.error === 'string'
        ? payload.error
        : res.status === 404
          ? 'Backend API endpoint not found (404). Make sure the backend server is running and properly deployed.'
          : `Request failed (${res.status})`;
    throw new ApiError(message, res.status, payload);
  }
  return payload as T;
}

export const api = {
  // Auth
  register: (body: {
    fullName: string;
    studentId: string;
    email: string;
    department: string;
    password: string;
    confirmPassword: string;
  }) =>
    request<{ ok: boolean; message: string; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  login: (body: { identifier: string; password: string }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),

  adminStatus: () =>
    request<{ passcodeConfigured: boolean; adminClaimed: boolean; setupRequired: boolean }>('/api/admin/status'),

  claimAdmin: (body: { fullName: string; email: string; password: string; confirmPassword: string }) =>
    request<{ token: string; user: AuthUser }>('/api/admin/claim', { method: 'POST', body: JSON.stringify(body) }),

  adminLogin: (password: string) =>
    request<{ token: string; user: AuthUser }>('/api/auth/admin-login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  forgotPassword: (email: string) =>
    request<{ message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  me: () => request<{ user: AuthUser }>('/api/auth/me'),

  // Upload
  uploadImage: (dataUrl: string) =>
    request<{ path: string; size: number }>('/api/uploads', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),

  // Dashboard
  getDashboard: () => request<DashboardPayload>('/api/dashboard'),

  // Items
  listItems: (params: {
    q?: string;
    category?: string;
    location?: string;
    status?: string;
    type?: string;
    dateFrom?: string;
    dateTo?: string;
    mine?: boolean;
  } = {}) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.category && params.category !== 'All') sp.set('category', params.category);
    if (params.location && params.location !== 'All') sp.set('location', params.location);
    if (params.status && params.status !== 'All') sp.set('status', params.status);
    if (params.type && params.type !== 'all') sp.set('type', params.type);
    if (params.dateFrom) sp.set('dateFrom', params.dateFrom);
    if (params.dateTo) sp.set('dateTo', params.dateTo);
    if (params.mine) sp.set('mine', 'true');
    const qs = sp.toString();
    return request<{ items: ItemDTO[] }>(`/api/items${qs ? `?${qs}` : ''}`);
  },

  getItemDetail: (id: string) =>
    request<{
      item: ItemDTO;
      possibleMatches: MatchCandidate[];
      claims: ClaimDTO[];
      claimCount: number;
      canManage: boolean;
    }>(`/api/items/${encodeURIComponent(id)}`),

  createItem: (body: {
    type: ReportType;
    title: string;
    category: ItemCategory;
    description: string;
    location: string;
    eventDate: string;
    imagePath: string;
  }) =>
    request<{ item: ItemDTO; possibleMatches: MatchCandidate[] }>('/api/items', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateItem: (
    id: string,
    body: Partial<{
      title: string;
      category: ItemCategory;
      description: string;
      location: string;
      eventDate: string;
      imagePath: string;
      status: ItemStatus;
    }>,
  ) =>
    request<{ item: ItemDTO }>(`/api/items/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  deleteItem: (id: string) =>
    request<{ ok: boolean }>(`/api/items/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Messages, Chatbox & Claims
  sendMessage: (itemId: string, body: { subject?: string; body: string; recipientId?: string }) =>
    request<{ message: MessageDTO }>(`/api/items/${encodeURIComponent(itemId)}/messages`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getChatThreads: () => request<{ threads: ChatThreadDTO[] }>('/api/chats/threads'),

  getItemChat: (itemId: string, partnerId?: string) => {
    const qs = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : '';
    return request<{
      messages: MessageDTO[];
      partner: PublicReporter | null;
      unreadTotal: number;
    }>(`/api/items/${encodeURIComponent(itemId)}/chat${qs}`);
  },

  getMessages: () => request<{ messages: MessageDTO[] }>('/api/messages'),

  markMessageRead: (id: string) =>
    request<{ ok: boolean }>(`/api/messages/${encodeURIComponent(id)}/read`, { method: 'PATCH' }),

  submitClaim: (itemId: string, verificationDetails: string) =>
    request<{ claim: ClaimDTO }>(`/api/items/${encodeURIComponent(itemId)}/claims`, {
      method: 'POST',
      body: JSON.stringify({ verificationDetails }),
    }),

  // Admin
  getAdminOverview: () => request<AdminOverviewPayload>('/api/admin/overview'),

  updateAdminItemStatus: (id: string, status: ItemStatus) =>
    request<{ item: ItemDTO }>(`/api/admin/items/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  reviewClaim: (id: string, status: 'approved' | 'rejected' | 'pending', adminNote: string) =>
    request<{ claim: ClaimDTO }>(`/api/admin/claims/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, adminNote }),
    }),

  toggleStudentActive: (id: string, active: boolean) =>
    request<{ student: { id: string; active: boolean } }>(`/api/admin/students/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    }),

  deleteAdminItem: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/items/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
