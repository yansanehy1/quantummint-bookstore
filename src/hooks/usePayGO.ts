import { useState, useEffect, useCallback } from 'react';

interface PayGOWallet {
  id: string;
  user_id: string;
  leones_balance: number;
  usd_balance: number;
  default_currency: 'SLL' | 'USD';
  auto_topup_enabled: boolean;
  auto_topup_amount: number;
  auto_topup_threshold: number;
  daily_spending_limit: number;
  monthly_spending_limit: number;
  total_deposited_leones: number;
  total_deposited_usd: number;
  total_spent_leones: number;
  total_spent_usd: number;
  is_active: boolean;
  is_suspended: boolean;
  suspension_reason?: string;
  last_used_at: string;
  created_at: string;
  updated_at: string;
}

interface PayGOTransaction {
  id: string;
  wallet_id: string;
  user_id: string;
  transaction_type: 'deposit' | 'charge' | 'refund' | 'adjustment' | 'bonus' | 'transfer_in' | 'transfer_out' | 'fee' | 'cashback';
  leones_amount: number;
  usd_amount: number;
  leones_balance_before: number;
  leones_balance_after: number;
  usd_balance_before: number;
  usd_balance_after: number;
  service_type?: 'video' | 'audiobook' | 'ebook' | 'live_stream';
  product_id?: string;
  product_title?: string;
  start_time?: string;
  end_time?: string;
  duration_seconds?: number;
  duration_minutes?: number;
  rate_per_minute_leones?: number;
  rate_per_minute_usd?: number;
  payment_method?: string;
  payment_provider?: string;
  payment_reference?: string;
  status: 'pending' | 'completed' | 'failed' | 'refunded';
  created_at: string;
}

interface PayGOSession {
  id: string;
  wallet_id: string;
  user_id: string;
  session_token: string;
  product_id: string;
  product_type: 'video' | 'audiobook' | 'ebook' | 'live_stream';
  started_at: string;
  last_heartbeat: string;
  ended_at?: string;
  total_duration_seconds: number;
  rate_per_minute_leones: number;
  rate_per_minute_usd: number;
  accumulated_leones: number;
  accumulated_usd: number;
  max_quality: string;
  current_quality: string;
  status: 'active' | 'paused' | 'ended' | 'expired' | 'cancelled';
}

interface BalanceCheck {
  has_sufficient_balance: boolean;
  current_leones_balance: number;
  current_usd_balance: number;
  required_leones: number;
  required_usd: number;
  can_proceed: boolean;
}

interface UsePayGOReturn {
  wallet: PayGOWallet | null;
  loading: boolean;
  error: string | null;
  transactions: PayGOTransaction[];
  activeSessions: PayGOSession[];
  refreshWallet: () => Promise<void>;
  depositFunds: (amount: number, currency: 'SLL' | 'USD', paymentMethod: string, reference?: string) => Promise<void>;
  checkBalance: (requiredLeones?: number, requiredUsd?: number) => Promise<BalanceCheck>;
  startSession: (productId: string, productType: string, quality?: string) => Promise<PayGOSession>;
  updateHeartbeat: (sessionToken: string) => Promise<void>;
  endSession: (sessionToken: string) => Promise<void>;
  getTransactions: (page?: number, limit?: number, type?: string) => Promise<void>;
  getActiveSessions: () => Promise<void>;
}

export const usePayGO = (token: string): UsePayGOReturn => {
  const [wallet, setWallet] = useState<PayGOWallet | null>(null);
  const [transactions, setTransactions] = useState<PayGOTransaction[]>([]);
  const [activeSessions, setActiveSessions] = useState<PayGOSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const baseURL = import.meta.env.VITE_PAYGO_API_URL || '';

  const localPayGOFallback = useCallback((endpoint: string, options: RequestInit = {}) => {
    const WALLET_KEY = 'qm_paygo_wallet_v1';
    const TXN_KEY = 'qm_paygo_txns_v1';
    const SESS_KEY = 'qm_paygo_sessions_v1';

    const now = new Date().toISOString();
    const defaultWallet: PayGOWallet = {
      id: 'paygo-w-1',
      user_id: 'user-learner-1',
      leones_balance: 500000,
      usd_balance: 25,
      default_currency: 'SLL',
      auto_topup_enabled: false,
      auto_topup_amount: 100000,
      auto_topup_threshold: 25000,
      daily_spending_limit: 250000,
      monthly_spending_limit: 2500000,
      total_deposited_leones: 500000,
      total_deposited_usd: 25,
      total_spent_leones: 0,
      total_spent_usd: 0,
      is_active: true,
      is_suspended: false,
      last_used_at: now,
      created_at: now,
      updated_at: now,
    };

    const readJson = <T,>(k: string, fallback: T): T => {
      try {
        const raw = localStorage.getItem(k);
        return raw ? (JSON.parse(raw) as T) : fallback;
      } catch {
        return fallback;
      }
    };
    const writeJson = (k: string, v: unknown) => {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch {
        // ignore
      }
    };

    const method = (options.method || 'GET').toUpperCase();
    const body = typeof options.body === 'string' && options.body ? JSON.parse(options.body) : {};
    const path = endpoint.split('?')[0];

    if (path === '/wallet') {
      const w = readJson(WALLET_KEY, defaultWallet);
      writeJson(WALLET_KEY, w);
      return w;
    }

    if (path === '/wallet/deposit' && method === 'POST') {
      const w = readJson(WALLET_KEY, defaultWallet);
      const amount = Number(body.amount || 0);
      const currency = body.currency === 'USD' ? 'USD' : 'SLL';
      const beforeSll = w.leones_balance;
      const beforeUsd = w.usd_balance;
      if (currency === 'USD') {
        w.usd_balance = Number((w.usd_balance + amount).toFixed(2));
        w.total_deposited_usd += amount;
      } else {
        w.leones_balance += amount;
        w.total_deposited_leones += amount;
      }
      w.updated_at = now;
      writeJson(WALLET_KEY, w);

      const txns = readJson<PayGOTransaction[]>(TXN_KEY, []);
      txns.unshift({
        id: `pg_txn_${Date.now()}`,
        wallet_id: w.id,
        user_id: w.user_id,
        transaction_type: 'deposit',
        leones_amount: currency === 'SLL' ? amount : 0,
        usd_amount: currency === 'USD' ? amount : 0,
        leones_balance_before: beforeSll,
        leones_balance_after: w.leones_balance,
        usd_balance_before: beforeUsd,
        usd_balance_after: w.usd_balance,
        payment_method: body.payment_method || 'orange_money',
        payment_reference: body.payment_reference || `PG-${Date.now()}`,
        status: 'completed',
        created_at: now,
      });
      writeJson(TXN_KEY, txns);
      return { success: true, wallet: w };
    }

    if (path === '/wallet/check-balance') {
      const w = readJson(WALLET_KEY, defaultWallet);
      const qs = new URLSearchParams(endpoint.split('?')[1] || '');
      const reqSll = Number(qs.get('required_leones') || 0);
      const reqUsd = Number(qs.get('required_usd') || 0);
      const ok = w.leones_balance >= reqSll && w.usd_balance >= reqUsd;
      return {
        has_sufficient_balance: ok,
        current_leones_balance: w.leones_balance,
        current_usd_balance: w.usd_balance,
        required_leones: reqSll,
        required_usd: reqUsd,
        can_proceed: ok,
      };
    }

    if (path === '/wallet/transactions') {
      return { transactions: readJson<PayGOTransaction[]>(TXN_KEY, []) };
    }

    if (path === '/sessions/start' && method === 'POST') {
      const w = readJson(WALLET_KEY, defaultWallet);
      const sessions = readJson<PayGOSession[]>(SESS_KEY, []);
      const session: PayGOSession = {
        id: `pg_sess_${Date.now()}`,
        wallet_id: w.id,
        user_id: w.user_id,
        session_token: `tok_${Date.now()}`,
        product_id: String(body.product_id || 'book'),
        product_type: body.product_type || 'audiobook',
        started_at: now,
        last_heartbeat: now,
        total_duration_seconds: 0,
        rate_per_minute_leones: 150,
        rate_per_minute_usd: 0.01,
        accumulated_leones: 0,
        accumulated_usd: 0,
        max_quality: '720p',
        current_quality: body.quality || '480p',
        status: 'active',
      };
      sessions.unshift(session);
      writeJson(SESS_KEY, sessions);
      return { session };
    }

    if (path === '/sessions/active') {
      const sessions = readJson<PayGOSession[]>(SESS_KEY, []).filter((s) => s.status === 'active');
      return { sessions };
    }

    if (path.endsWith('/heartbeat') && method === 'POST') {
      const sessTok = path.split('/')[2];
      const sessions = readJson<PayGOSession[]>(SESS_KEY, []).map((s) =>
        s.session_token === sessTok
          ? {
              ...s,
              last_heartbeat: now,
              total_duration_seconds: s.total_duration_seconds + 30,
              accumulated_leones: s.accumulated_leones + Math.round(s.rate_per_minute_leones / 2),
              accumulated_usd: Number((s.accumulated_usd + s.rate_per_minute_usd / 2).toFixed(4)),
            }
          : s
      );
      writeJson(SESS_KEY, sessions);
      return { success: true };
    }

    if (path.endsWith('/end') && method === 'POST') {
      const sessTok = path.split('/')[2];
      const sessions = readJson<PayGOSession[]>(SESS_KEY, []).map((s) =>
        s.session_token === sessTok ? { ...s, status: 'ended' as const, ended_at: now } : s
      );
      writeJson(SESS_KEY, sessions);
      return { success: true };
    }

    return {};
  }, []);

  const apiCall = useCallback(async (endpoint: string, options: RequestInit = {}) => {
    if (!baseURL) {
      return localPayGOFallback(endpoint, options);
    }

    try {
      const response = await fetch(`${baseURL}/api${endpoint}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...options.headers,
        },
        ...options,
      });

      if (!response.ok) {
        if (response.status === 404 || response.status >= 500) {
          return localPayGOFallback(endpoint, options);
        }
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }

      return response.json();
    } catch {
      return localPayGOFallback(endpoint, options);
    }
  }, [token, baseURL, localPayGOFallback]);

  // Refresh wallet data
  const refreshWallet = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await apiCall('/wallet');
      setWallet(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch wallet');
    } finally {
      setLoading(false);
    }
  }, [apiCall]);

  // Deposit funds
  const depositFunds = useCallback(async (
    amount: number,
    currency: 'SLL' | 'USD',
    paymentMethod: string,
    reference?: string
  ) => {
    try {
      await apiCall('/wallet/deposit', {
        method: 'POST',
        body: JSON.stringify({
          amount,
          currency,
          payment_method: paymentMethod,
          payment_reference: reference,
        }),
      });

      // Refresh wallet after deposit
      await refreshWallet();
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Deposit failed');
    }
  }, [apiCall, refreshWallet]);

  // Check balance
  const checkBalance = useCallback(async (
    requiredLeones = 0,
    requiredUsd = 0
  ): Promise<BalanceCheck> => {
    try {
      const params = new URLSearchParams({
        required_leones: requiredLeones.toString(),
        required_usd: requiredUsd.toString(),
      });

      const data = await apiCall(`/wallet/check-balance?${params}`);
      return data;
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Balance check failed');
    }
  }, [apiCall]);

  // Start usage session
  const startSession = useCallback(async (
    productId: string,
    productType: string,
    quality = '480p'
  ): Promise<PayGOSession> => {
    try {
      const data = await apiCall('/sessions/start', {
        method: 'POST',
        body: JSON.stringify({
          product_id: productId,
          product_type: productType,
          quality,
        }),
      });

      return data.session;
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Failed to start session');
    }
  }, [apiCall]);

  // Update session heartbeat
  const updateHeartbeat = useCallback(async (sessionToken: string) => {
    try {
      await apiCall(`/sessions/${sessionToken}/heartbeat`, {
        method: 'POST',
      });
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Failed to update heartbeat');
    }
  }, [apiCall]);

  // End session
  const endSession = useCallback(async (sessionToken: string) => {
    try {
      const data = await apiCall(`/sessions/${sessionToken}/end`, {
        method: 'POST',
      });

      // Refresh wallet after session ends (charges applied)
      await refreshWallet();
      
      return data;
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Failed to end session');
    }
  }, [apiCall, refreshWallet]);

  // Get transactions
  const getTransactions = useCallback(async (
    page = 1,
    limit = 20,
    type?: string
  ) => {
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: limit.toString(),
      });

      if (type) {
        params.append('type', type);
      }

      const data = await apiCall(`/wallet/transactions?${params}`);
      setTransactions(data.transactions || []);
      return data;
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Failed to fetch transactions');
    }
  }, [apiCall]);

  // Get active sessions
  const getActiveSessions = useCallback(async () => {
    try {
      const data = await apiCall('/sessions/active');
      setActiveSessions(data.sessions || []);
      return data.sessions;
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Failed to fetch active sessions');
    }
  }, [apiCall]);

  // Initialize wallet on mount
  useEffect(() => {
    if (token || !baseURL) {
      refreshWallet();
      getTransactions();
      getActiveSessions();
    } else {
      setLoading(false);
    }
  }, [token, baseURL, refreshWallet, getTransactions, getActiveSessions]);

  // Auto-refresh active sessions every 30 seconds
  useEffect(() => {
    if (!token && baseURL) return;

    const interval = setInterval(() => {
      getActiveSessions();
    }, 30000);

    return () => clearInterval(interval);
  }, [token, baseURL, getActiveSessions]);

  // Auto-update heartbeats for active sessions
  useEffect(() => {
    if ((!token && baseURL) || activeSessions.length === 0) return;

    const interval = setInterval(() => {
      activeSessions.forEach(session => {
        updateHeartbeat(session.session_token).catch(console.error);
      });
    }, 30000); // Every 30 seconds

    return () => clearInterval(interval);
  }, [token, baseURL, activeSessions, updateHeartbeat]);

  return {
    wallet,
    loading,
    error,
    transactions,
    activeSessions,
    refreshWallet,
    depositFunds,
    checkBalance,
    startSession,
    updateHeartbeat,
    endSession,
    getTransactions,
    getActiveSessions,
  };
};
