// ============================================================
// Frontend Payment Service – Client & Mock Fallback for Payment Flows
// ============================================================

import { API_BASE_URL } from '../utils/api';
import type { Transaction, SavedPaymentMethod, PaymentMethod } from '../types/payments';

export type { Transaction, SavedPaymentMethod };
export type SavedMethod = SavedPaymentMethod;

const USE_REMOTE_API = Boolean(import.meta.env.VITE_API_BASE_URL);
const base = API_BASE_URL.replace(/\/api$/, '');

const STORAGE_WALLET_KEY = 'qm_mock_wallet_v1';
const STORAGE_TXN_KEY = 'qm_mock_wallet_txns_v1';

interface MockWalletState {
    balanceSLL: number;
    balanceUSD: number;
    savedMethods: SavedPaymentMethod[];
}

const DEFAULT_WALLET_STATE: MockWalletState = {
    balanceSLL: 2_500_000,
    balanceUSD: 120.0,
    savedMethods: [
        {
            id: 'pm-orange-1',
            type: 'orange_money',
            phoneNumber: '+232 76 555 0199',
            isDefault: true,
        },
    ],
};

const DEFAULT_TRANSACTIONS: Transaction[] = [
    {
        id: 'txn-init-1',
        type: 'deposit',
        paymentMethod: 'orange_money',
        amount: 500_000,
        currency: 'SLL',
        platformFee: 0,
        externalRef: 'OM-20260301-9421',
        phoneNumber: '+232 76 555 0199',
        description: 'Orange Money wallet top-up',
        status: 'completed',
        createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
    },
    {
        id: 'txn-init-2',
        type: 'purchase',
        amount: 15,
        currency: 'USD',
        platformFee: 0,
        externalRef: 'ORD-QM-88412',
        description: 'Purchased Quantum Mechanics & Relativity in Practice',
        status: 'completed',
        createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    },
    {
        id: 'txn-init-3',
        type: 'deposit',
        paymentMethod: 'stripe',
        amount: 50,
        currency: 'USD',
        platformFee: 1.75,
        externalRef: 'ch_mock_stripe_01',
        description: 'Card deposit via Stripe',
        status: 'completed',
        createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    },
];

function loadMockWallet(): MockWalletState {
    try {
        const raw = localStorage.getItem(STORAGE_WALLET_KEY);
        if (raw) return JSON.parse(raw);
    } catch {
        // ignore
    }
    return { ...DEFAULT_WALLET_STATE, savedMethods: [...DEFAULT_WALLET_STATE.savedMethods] };
}

function saveMockWallet(state: MockWalletState) {
    try {
        localStorage.setItem(STORAGE_WALLET_KEY, JSON.stringify(state));
    } catch {
        // ignore
    }
}

function loadMockTransactions(): Transaction[] {
    try {
        const raw = localStorage.getItem(STORAGE_TXN_KEY);
        if (raw) return JSON.parse(raw);
    } catch {
        // ignore
    }
    return [...DEFAULT_TRANSACTIONS];
}

function saveMockTransactions(txns: Transaction[]) {
    try {
        localStorage.setItem(STORAGE_TXN_KEY, JSON.stringify(txns));
    } catch {
        // ignore
    }
}

function authHeaders(): Record<string, string> {
    const token =
        localStorage.getItem('auth_token') ||
        localStorage.getItem('token') ||
        sessionStorage.getItem('auth_token') ||
        sessionStorage.getItem('token') ||
        '';
    return { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
}

async function handleResponse<T>(res: Response): Promise<T> {
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Request failed: ${res.status}`);
    return data as T;
}

// ─── Wallet ──────────────────────────────────────────────────────────────────

export async function getWalletBalance() {
    if (USE_REMOTE_API) {
        try {
            const res = await fetch(`${base}/wallet/balance`, { headers: authHeaders() });
            if (res.ok) {
                return await handleResponse<{
                    balanceSLL: number;
                    balanceUSD: number;
                    balanceSLLinUSD: number;
                    savedMethods: SavedPaymentMethod[];
                }>(res);
            }
        } catch {
            // fallback to local mock state
        }
    }

    const rate = await fetchExchangeRate();
    const state = loadMockWallet();
    return {
        balanceSLL: state.balanceSLL,
        balanceUSD: state.balanceUSD,
        balanceSLLinUSD: parseFloat((state.balanceSLL / rate).toFixed(2)),
        savedMethods: state.savedMethods,
    };
}

export async function getTransactionHistory(params: {
    page?: number;
    limit?: number;
    type?: string;
    method?: string;
    status?: string;
} = {}) {
    if (USE_REMOTE_API) {
        try {
            const qs = new URLSearchParams();
            Object.entries(params).forEach(([k, v]) => {
                if (v !== undefined) qs.set(k, String(v));
            });
            const res = await fetch(`${base}/wallet/transactions?${qs}`, { headers: authHeaders() });
            if (res.ok) {
                return await handleResponse<{
                    transactions: Transaction[];
                    pagination: { page: number; limit: number; total: number; pages: number };
                }>(res);
            }
        } catch {
            // fallback to local mock state
        }
    }

    let txns = loadMockTransactions();
    if (params.type) txns = txns.filter((t) => t.type === params.type);
    if (params.method) txns = txns.filter((t) => t.paymentMethod === params.method);
    if (params.status) txns = txns.filter((t) => t.status === params.status);

    const page = params.page || 1;
    const limit = params.limit || 20;
    const start = (page - 1) * limit;
    const paged = txns.slice(start, start + limit);

    return {
        transactions: paged,
        pagination: {
            page,
            limit,
            total: txns.length,
            pages: Math.max(1, Math.ceil(txns.length / limit)),
        },
    };
}

// ─── Deposits ─────────────────────────────────────────────────────────────────
// TODO: Connect real Mobile Money & Stripe payment webhooks when backend is attached

export async function depositMobileMoney(params: {
    method: 'orange_money' | 'afrimoney' | 'qmoney';
    phoneNumber: string;
    amountSLL: number;
}) {
    if (USE_REMOTE_API) {
        try {
            const res = await fetch(`${base}/payments/deposit`, {
                method: 'POST',
                headers: authHeaders(),
                body: JSON.stringify({
                    method: params.method,
                    amount: params.amountSLL,
                    phoneNumber: params.phoneNumber,
                    currency: 'SLL',
                }),
            });
            if (res.ok) {
                return await handleResponse<{ success: boolean; externalRef: string; message: string; status: string }>(res);
            }
        } catch {
            // fallback to mock
        }
    }

    const wallet = loadMockWallet();
    wallet.balanceSLL += params.amountSLL;
    saveMockWallet(wallet);

    const ref = `MM-${Date.now().toString().slice(-6)}`;
    const txns = loadMockTransactions();
    txns.unshift({
        id: `txn_${Date.now()}`,
        type: 'deposit',
        paymentMethod: params.method,
        amount: params.amountSLL,
        currency: 'SLL',
        platformFee: 0,
        externalRef: ref,
        phoneNumber: params.phoneNumber,
        description: `Deposit via ${params.method.replace('_', ' ')}`,
        status: 'completed',
        createdAt: new Date().toISOString(),
    });
    saveMockTransactions(txns);

    return {
        success: true,
        externalRef: ref,
        message: `Deposited Le ${params.amountSLL.toLocaleString()} to your wallet`,
        status: 'completed',
    };
}

export async function depositStripe(params: { amountUSD: number }) {
    if (USE_REMOTE_API) {
        try {
            const res = await fetch(`${base}/payments/deposit`, {
                method: 'POST',
                headers: authHeaders(),
                body: JSON.stringify({ method: 'stripe', amount: params.amountUSD, currency: 'USD' }),
            });
            if (res.ok) {
                return await handleResponse<{ success: boolean; externalRef: string; message: string; status: string }>(res);
            }
        } catch {
            // fallback to mock
        }
    }

    const wallet = loadMockWallet();
    wallet.balanceUSD = parseFloat((wallet.balanceUSD + params.amountUSD).toFixed(2));
    saveMockWallet(wallet);

    const ref = `ch_mock_${Date.now().toString().slice(-6)}`;
    const fee = previewDepositFee('stripe', params.amountUSD).fee;
    const txns = loadMockTransactions();
    txns.unshift({
        id: `txn_${Date.now()}`,
        type: 'deposit',
        paymentMethod: 'stripe',
        amount: params.amountUSD,
        currency: 'USD',
        platformFee: fee,
        externalRef: ref,
        description: 'Stripe card deposit',
        status: 'completed',
        createdAt: new Date().toISOString(),
    });
    saveMockTransactions(txns);

    return {
        success: true,
        externalRef: ref,
        message: `Deposited $${params.amountUSD.toFixed(2)} via Stripe`,
        status: 'completed',
    };
}

// ─── Withdrawals ──────────────────────────────────────────────────────────────

export async function withdrawMobileMoney(params: {
    method: 'orange_money' | 'afrimoney' | 'qmoney';
    phoneNumber: string;
    amountSLL: number;
}) {
    if (USE_REMOTE_API) {
        try {
            const res = await fetch(`${base}/payments/withdraw`, {
                method: 'POST',
                headers: authHeaders(),
                body: JSON.stringify({ method: params.method, amount: params.amountSLL, phoneNumber: params.phoneNumber }),
            });
            if (res.ok) {
                return await handleResponse<{ success: boolean; externalRef: string; message: string; netAmount: number; platformFee: number }>(res);
            }
        } catch {
            // fallback to mock
        }
    }

    const wallet = loadMockWallet();
    if (wallet.balanceSLL < params.amountSLL) {
        throw new Error('Insufficient SLL balance for withdrawal');
    }
    wallet.balanceSLL -= params.amountSLL;
    saveMockWallet(wallet);

    const ref = `WD-${Date.now().toString().slice(-6)}`;
    const txns = loadMockTransactions();
    txns.unshift({
        id: `txn_${Date.now()}`,
        type: 'withdrawal',
        paymentMethod: params.method,
        amount: params.amountSLL,
        currency: 'SLL',
        platformFee: 0,
        externalRef: ref,
        phoneNumber: params.phoneNumber,
        description: `Withdrawal to ${params.phoneNumber}`,
        status: 'completed',
        createdAt: new Date().toISOString(),
    });
    saveMockTransactions(txns);

    return {
        success: true,
        externalRef: ref,
        message: `Withdrew Le ${params.amountSLL.toLocaleString()} to ${params.phoneNumber}`,
        netAmount: params.amountSLL,
        platformFee: 0,
    };
}

export async function withdrawStripe(params: { amountUSD: number }) {
    if (USE_REMOTE_API) {
        try {
            const res = await fetch(`${base}/payments/withdraw`, {
                method: 'POST',
                headers: authHeaders(),
                body: JSON.stringify({ method: 'stripe', amount: params.amountUSD }),
            });
            if (res.ok) {
                return await handleResponse<{ success: boolean; externalRef: string; message: string; netAmount: number; platformFee: number }>(res);
            }
        } catch {
            // fallback to mock
        }
    }

    const wallet = loadMockWallet();
    if (wallet.balanceUSD < params.amountUSD) {
        throw new Error('Insufficient USD balance for withdrawal');
    }
    const { fee, netAmount } = previewWithdrawalFee('stripe', params.amountUSD);
    wallet.balanceUSD = parseFloat((wallet.balanceUSD - params.amountUSD).toFixed(2));
    saveMockWallet(wallet);

    const ref = `po_mock_${Date.now().toString().slice(-6)}`;
    const txns = loadMockTransactions();
    txns.unshift({
        id: `txn_${Date.now()}`,
        type: 'withdrawal',
        paymentMethod: 'stripe',
        amount: params.amountUSD,
        currency: 'USD',
        platformFee: fee,
        externalRef: ref,
        description: 'Stripe Connect payout',
        status: 'completed',
        createdAt: new Date().toISOString(),
    });
    saveMockTransactions(txns);

    return {
        success: true,
        externalRef: ref,
        message: `Withdrew $${netAmount.toFixed(2)} to connected Stripe account`,
        netAmount,
        platformFee: fee,
    };
}

// ─── Stripe Connect ───────────────────────────────────────────────────────────

export async function getStripeConnectUrl(): Promise<string> {
    if (USE_REMOTE_API) {
        try {
            const res = await fetch(`${base}/payments/stripe/connect`, { headers: authHeaders() });
            if (res.ok) {
                const data = await handleResponse<{ connectUrl: string }>(res);
                return data.connectUrl;
            }
        } catch {
            // fallback to mock connect
        }
    }

    // Mock local connection so StripeConnect works cleanly offline without external redirect
    const wallet = loadMockWallet();
    const existing = wallet.savedMethods.find((m) => m.type === 'stripe');
    if (!existing) {
        wallet.savedMethods.push({
            id: 'pm-stripe-1',
            type: 'stripe' as PaymentMethod,
            stripeAccountId: 'acct_mock_quantummint_01',
            stripeConnectedAt: new Date().toISOString(),
            isDefault: false,
        });
        saveMockWallet(wallet);
    }
    return '#stripe-connected';
}

export async function disconnectStripe() {
    if (USE_REMOTE_API) {
        try {
            const res = await fetch(`${base}/payments/stripe/disconnect`, {
                method: 'DELETE',
                headers: authHeaders(),
            });
            if (res.ok) {
                return await handleResponse<{ success: boolean; message: string }>(res);
            }
        } catch {
            // fallback to mock
        }
    }

    const wallet = loadMockWallet();
    wallet.savedMethods = wallet.savedMethods.filter((m) => m.type !== 'stripe');
    saveMockWallet(wallet);
    return { success: true, message: 'Stripe account disconnected' };
}

// ─── Exchange rate (live from main API) ─────────────────────────────────────

export const SLL_TO_USD_DEFAULT = 59;

let _cachedRate = SLL_TO_USD_DEFAULT;
let _cacheTime = 0;
const RATE_CACHE_MS = 5 * 60 * 1000;

export async function fetchExchangeRate(): Promise<number> {
    const now = Date.now();
    if (now - _cacheTime < RATE_CACHE_MS && _cachedRate > 0) {
        return _cachedRate;
    }
    if (USE_REMOTE_API) {
        try {
            const res = await fetch(`${API_BASE_URL}/subscriptions/plans`);
            if (res.ok) {
                const data = await res.json();
                if (data.exchangeRate > 0) {
                    _cachedRate = data.exchangeRate;
                    _cacheTime = now;
                    return _cachedRate;
                }
            }
        } catch {
            // use cached or default
        }
    }
    return _cachedRate;
}

/** @deprecated Use fetchExchangeRate() or useExchangeRate hook — static fallback only */
export const SLL_TO_USD = SLL_TO_USD_DEFAULT;

export function previewDepositFee(method: string, amount: number) {
    if (method === 'stripe') {
        const fee = parseFloat(((amount * 2.9) / 100 + 0.30).toFixed(2));
        return { fee, total: parseFloat((amount + fee).toFixed(2)), label: '2.9% + $0.30' };
    }
    return { fee: 0, total: amount, label: 'Free' };
}

export function previewWithdrawalFee(method: string, amount: number) {
    if (method === 'stripe') {
        const fee = parseFloat(((amount * 5) / 100).toFixed(2));
        return { fee, netAmount: parseFloat((amount - fee).toFixed(2)), label: '5% platform fee' };
    }
    return { fee: 0, netAmount: amount, label: 'Free' };
}

// ─── Purchases ──────────────────────────────────────────────────────────────

export async function purchaseBook(params: {
    bookId: string;
    amount: number;
    currency: 'SLL' | 'USD';
}) {
    if (USE_REMOTE_API) {
        try {
            const res = await fetch(`${base}/purchase`, {
                method: 'POST',
                headers: authHeaders(),
                body: JSON.stringify(params),
            });
            if (res.ok) {
                return await handleResponse<{ success: boolean; message: string; purchaseId: string; transactionId: string }>(res);
            }
        } catch {
            // fallback to mock
        }
    }

    const wallet = loadMockWallet();
    if (params.currency === 'USD') {
        if (wallet.balanceUSD < params.amount) {
            throw new Error('Insufficient USD wallet balance');
        }
        wallet.balanceUSD = parseFloat((wallet.balanceUSD - params.amount).toFixed(2));
    } else {
        if (wallet.balanceSLL < params.amount) {
            throw new Error('Insufficient SLL wallet balance');
        }
        wallet.balanceSLL -= params.amount;
    }
    saveMockWallet(wallet);

    const txnId = `txn_${Date.now()}`;
    const txns = loadMockTransactions();
    txns.unshift({
        id: txnId,
        type: 'purchase',
        amount: params.amount,
        currency: params.currency,
        platformFee: 0,
        externalRef: `PUR-${Date.now().toString().slice(-6)}`,
        description: `Book purchase (${params.bookId})`,
        status: 'completed',
        createdAt: new Date().toISOString(),
    });
    saveMockTransactions(txns);

    return {
        success: true,
        message: 'Purchase completed successfully',
        purchaseId: `pur_${Date.now()}`,
        transactionId: txnId,
    };
}
