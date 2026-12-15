import type {
  AuthUser,
  BankDetail,
  ClientGroup,
  ClientProfile,
  CreateOrderInput,
  DealerBroadcast,
  DeliveryChargeItem,
  KycSubmission,
  MarketState,
  Order,
  RateAlert,
  ScripConfig,
} from '@bullion-desk/shared';

const savedServerUrl =
  typeof window !== 'undefined' ? localStorage.getItem('bullion_server_url') : null;
const isNativeShell =
  typeof window !== 'undefined' &&
  Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());

export const API_BASE =
  savedServerUrl ||
  import.meta.env.VITE_API_URL ||
  (isNativeShell ? 'https://rolling-researcher-pipes-circuits.trycloudflare.com' : '');

export const WS_BASE = API_BASE
  ? API_BASE.replace(/^http/, 'ws')
  : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`;

const TOKEN_KEY = 'bullion_auth_token';

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    ...(init?.headers as Record<string, string> | undefined),
  };
  const token = getAuthToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (init?.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(typeof data?.error === 'string' ? data.error : 'Request failed') as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export const api = {
  login: (username: string, password: string) =>
    request<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  getMe: () => request<{ user: AuthUser }>('/api/auth/me'),
  getMarket: (group: ClientGroup = 'GROUP_B') =>
    request<MarketState>(`/api/market?group=${group}`),
  getScrips: () => request<ScripConfig[]>('/api/scrips'),
  updateScrip: (
    id: string,
    patch: Partial<Pick<ScripConfig, 'manualOffset' | 'bidSpread' | 'purityDiscount' | 'isActive'>>
  ) => request<ScripConfig>(`/api/scrips/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  setFreeze: (isFrozen: boolean, reason?: string) =>
    request<{ isFrozen: boolean; freezeReason: string | null }>('/api/market/freeze', {
      method: 'POST',
      body: JSON.stringify({ isFrozen, reason }),
    }),
  getClients: () => request<ClientProfile[]>('/api/clients'),
  getOrders: () => request<Order[]>('/api/orders'),
  createOrder: (input: CreateOrderInput) =>
    request<Order>('/api/orders', { method: 'POST', body: JSON.stringify(input) }),
  confirmOrder: (id: string) =>
    request<Order>(`/api/orders/${id}/confirm`, { method: 'POST' }),
  cancelOrder: (id: string) =>
    request<Order>(`/api/orders/${id}/cancel`, { method: 'POST' }),
  getPositions: () =>
    request<
      Array<{
        metal: string;
        settlement: string;
        buyGrams: number;
        sellGrams: number;
        netGrams: number;
        buyCount: number;
        sellCount: number;
        totalTurnoverInr: number;
      }>
    >('/api/positions'),
  sendAiCommand: (payload: {
    text: string;
    sessionId: string;
    role: 'DEALER' | 'CLIENT';
    clientId?: string;
    autoExecute?: boolean;
  }) =>
    request<{
      parsed: {
        intent: string;
        confidence: number;
        explanation: string;
        usedContext: boolean;
        targetScripIds?: string[];
        side?: 'BUY' | 'SELL';
        qtyUnits?: number;
        limitRate?: number;
      };
      executed: boolean;
      message: string;
      order?: Order;
    }>('/api/ai/command', { method: 'POST', body: JSON.stringify(payload) }),
  transcribeAudio: (audioBase64: string, mimeType: string = 'audio/webm') =>
    request<{ transcript: string; provider: string }>('/api/ai/transcribe', {
      method: 'POST',
      body: JSON.stringify({ audioBase64, mimeType }),
    }),
  simulateWhatsApp: (phone: string, text: string) =>
    request<{ reply: string; role: 'OWNER' | 'SUB_DEALER' | 'PUBLIC' }>('/api/whatsapp/simulate', {
      method: 'POST',
      body: JSON.stringify({ phone, text }),
    }),
  getWhatsAppMessages: (phone?: string) =>
    request<
      Array<{
        id: string;
        phone: string;
        senderRole: string;
        direction: 'INBOUND' | 'OUTBOUND';
        text: string;
        timestamp: number;
      }>
    >(`/api/whatsapp/messages${phone ? `?phone=${encodeURIComponent(phone)}` : ''}`),
  getHedging: () =>
    request<{
      mode: 'LIVE' | 'SHADOW';
      residuals: { goldGrams: number; silverGrams: number };
      executions: Array<{
        id: string;
        metal: string;
        contract: string;
        side: string;
        lots: number;
        grams: number;
        mcxPrice: number;
        mode: string;
        slippageSavedInr: number;
        createdAt: number;
      }>;
    }>('/api/hedging'),
  setHedgingMode: (mode: 'LIVE' | 'SHADOW') =>
    request<{ mode: 'LIVE' | 'SHADOW' }>('/api/hedging/mode', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),
  getSpreadStatus: () =>
    request<{
      goldVaultGrams: number;
      silverVaultKg: number;
      velocityCount5s: number;
      toxicFlowAlert: boolean;
      recommendedSilverAskSkewInr: number;
      recommendedGoldAskSkewInr: number;
    }>('/api/risk/spread-status'),
  getUnfixedPositions: () =>
    request<
      Array<{
        id: string;
        clientId: string;
        clientName: string;
        metal: 'GOLD' | 'SILVER';
        grams: number;
        entryRatePerUnit: number;
        marginDepositedInr: number;
        currentRatePerUnit: number;
        mtmLossInr: number;
        marginUtilizationPct: number;
        riskStatus: 'HEALTHY' | 'WARNING' | 'MARGIN_CALL';
        status: 'OPEN' | 'LIQUIDATED';
      }>
    >('/api/risk/unfixed'),
  createUnfixedPosition: (payload: {
    clientId: string;
    metal: 'GOLD' | 'SILVER';
    grams: number;
    entryRatePerUnit: number;
    marginDepositedInr: number;
  }) => request('/api/risk/unfixed', { method: 'POST', body: JSON.stringify(payload) }),
  liquidateUnfixedPosition: (id: string) =>
    request(`/api/risk/unfixed/${id}/liquidate`, { method: 'POST' }),
  getRtgsVerifications: () =>
    request<
      Array<{
        id: string;
        clientId: string;
        remitterName: string;
        expectedLegalName: string;
        amountInr: number;
        utrNumber: string;
        status: 'VERIFIED' | 'BLOCKED_NAME_MISMATCH';
        deliveryToken: string | null;
        barSerial: string | null;
        measuredGrams: number | null;
        ewayBillNo: string | null;
      }>
    >('/api/compliance/rtgs'),
  verifyRtgs: (payload: {
    clientId: string;
    remitterName: string;
    amountInr: number;
    utrNumber: string;
    barSerial?: string;
    measuredGrams?: number;
  }) =>
    request<{
      status: 'VERIFIED' | 'BLOCKED_NAME_MISMATCH';
      deliveryToken: string | null;
      ewayBillNo: string | null;
    }>('/api/compliance/rtgs/verify', { method: 'POST', body: JSON.stringify(payload) }),
  getAlerts: (clientId?: string) =>
    request<RateAlert[]>(`/api/alerts${clientId ? `?clientId=${encodeURIComponent(clientId)}` : ''}`),
  createAlert: (payload: {
    clientId?: string;
    scripId: string;
    scripCode: string;
    targetRate: number;
    direction: 'ABOVE' | 'BELOW';
  }) => request<RateAlert>('/api/alerts', { method: 'POST', body: JSON.stringify(payload) }),
  deleteAlert: (id: string) => request<{ deleted: boolean }>(`/api/alerts/${id}`, { method: 'DELETE' }),
  getBroadcasts: () => request<DealerBroadcast[]>('/api/broadcasts'),
  createBroadcast: (payload: {
    title: string;
    body: string;
    category: 'CIRCULAR' | 'RATE_ALERT' | 'HOLIDAY';
  }) => request<DealerBroadcast>('/api/broadcasts', { method: 'POST', body: JSON.stringify(payload) }),
  getBankDetails: () => request<BankDetail[]>('/api/bank-details'),
  getDeliveryCharges: () => request<DeliveryChargeItem[]>('/api/delivery/charges'),
  getDeliveryDockets: (clientId?: string) =>
    request<
      Array<{
        id: string;
        clientId: string;
        amountInr: number;
        utrNumber: string;
        status: string;
        deliveryToken: string | null;
        barSerial: string | null;
        measuredGrams: number | null;
        ewayBillNo: string | null;
        createdAt: number;
      }>
    >(`/api/delivery/dockets${clientId ? `?clientId=${encodeURIComponent(clientId)}` : ''}`),
  getKyc: () => request<KycSubmission[]>('/api/kyc'),
  submitKyc: (payload: {
    clientId?: string;
    firmName: string;
    gstin: string;
    panNumber: string;
    aadhaarLast4: string;
    bankAccount: string;
    ifsc: string;
  }) => request<KycSubmission>('/api/kyc', { method: 'POST', body: JSON.stringify(payload) }),
  updateKycStatus: (id: string, status: 'PENDING' | 'VERIFIED' | 'REJECTED') =>
    request<KycSubmission>(`/api/kyc/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  getMarketInsights: () =>
    request<{
      history: Array<{ timestamp: number; goldMcx: number; silverMcx: number }>;
      bounds: { goldHigh: number; goldLow: number; silverHigh: number; silverLow: number };
      news: Array<{ id: string; title: string; source: string; time: string; impact: string }>;
      economicCalendar: Array<{
        id: string;
        time: string;
        event: string;
        impact: string;
        forecast: string;
      }>;
    }>('/api/market/insights'),
  submitRegistrationRequest: (payload: {
    name: string;
    firmName: string;
    phone: string;
    email?: string;
    city: string;
    gstin?: string;
    notes?: string;
  }) =>
    request<{ id: string; status: string }>('/api/auth/register-request', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getRegistrations: () =>
    request<
      Array<{
        id: string;
        name: string;
        firmName: string;
        phone: string;
        email: string | null;
        city: string;
        gstin: string | null;
        notes: string | null;
        status: 'PENDING' | 'APPROVED' | 'REJECTED';
        assignedUsername: string | null;
        createdAt: number;
      }>
    >('/api/admin/registrations'),
  approveRegistration: (
    id: string,
    payload: {
      clientGroup: ClientGroup;
      maxGoldGrams?: number;
      maxSilverKg?: number;
    }
  ) =>
    request<{
      inviteCode: string;
      expiresAt: number;
      firmName: string;
      phone: string;
    }>(`/api/admin/registrations/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  rejectRegistration: (id: string) =>
    request<{ id: string; status: string }>(`/api/admin/registrations/${id}/reject`, {
      method: 'POST',
    }),
  createSubDealer: (payload: {
    name: string;
    firmName: string;
    phone: string;
    gstin?: string;
    clientGroup: ClientGroup;
    maxGoldGrams?: number;
    maxSilverKg?: number;
  }) =>
    request<{
      clientId: string;
      inviteCode: string;
      expiresAt: number;
      firmName: string;
      phone: string;
    }>('/api/admin/subdealers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  activateInvite: (payload: {
    inviteCode: string;
    phone: string;
    username: string;
    password: string;
  }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/activate-invite', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
