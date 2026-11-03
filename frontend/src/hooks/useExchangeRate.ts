import { useState, useEffect, useCallback } from 'react';
import { subscriptionsAPI } from '../utils/api';

const DEFAULT_RATE = 59;
const XE_BASE = 'https://www.xe.com/currencyconverter/convert/';

function xeUrl(from = 'USD', to = 'SLE', amount = 1) {
    const params = new URLSearchParams({ Amount: String(amount), From: from, To: to });
    return `${XE_BASE}?${params.toString()}`;
}

async function tryFetchXeRate(): Promise<number | null> {
    try {
        const url = xeUrl();
        // Try to fetch the XE converter page and extract a visible rate from HTML.
        // NOTE: this may be blocked by CORS in browsers; callers should handle null fallbacks.
        const res = await fetch(url, { method: 'GET' });
        if (!res.ok) return null;
        const txt = await res.text();

        // Heuristic: look for a pattern like "1 USD = 15,000.00 SLL" or just a number near "SLE"/"SLL".
        const rx = /1\s*USD\s*=\s*([0-9\.,]+)\s*(?:SLE|SLL|Le|Sierra)/i;
        const m = txt.match(rx);
        if (m && m[1]) {
            const n = parseFloat(m[1].replace(/,/g, ''));
            if (!Number.isNaN(n) && n > 0) return n;
        }

        // Fallback: try to find common class-based string (best-effort)
        const alt = txt.match(/([0-9\.,]+)\s*\n?\s*(?:SLE|SLL)/i);
        if (alt && alt[1]) {
            const n = parseFloat(alt[1].replace(/,/g, ''));
            if (!Number.isNaN(n) && n > 0) return n;
        }
    } catch (e) {
        // network/CORS errors expected; return null to allow fallback
    }
    return null;
}

export function useExchangeRate() {
    const [rate, setRate] = useState(DEFAULT_RATE);
    const [loading, setLoading] = useState(true);

    const refresh = useCallback(async () => {
        setLoading(true);
        // 1) Try XE directly (best-effort). In many browser setups this will be blocked by CORS.
        try {
            const xeRate = await tryFetchXeRate();
            if (xeRate && xeRate > 0) {
                setRate(xeRate);
                setLoading(false);
                return;
            }
        } catch (e) {
            // ignore and fall through to backend fallback
        }

        // 2) Fallback to backend-stored rate (existing behaviour)
        try {
            const { exchangeRate } = await subscriptionsAPI.getPlans();
            if (exchangeRate > 0) setRate(exchangeRate);
        } catch {
            // keep last known rate
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { refresh(); }, [refresh]);

    return { rate, loading, refresh, sourceUrl: xeUrl() };
}
