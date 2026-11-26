import { useState, useEffect, useCallback } from 'react';
import { subscriptionsAPI } from '../utils/api';

const DEFAULT_RATE = 59;
const CACHE_KEY = 'qm_exchange_rate_v1';
const XE_BASE = 'https://www.xe.com/currencyconverter/convert/';

function xeUrl(from = 'USD', to = 'SLE', amount = 1) {
    const params = new URLSearchParams({ Amount: String(amount), From: from, To: to });
    return `${XE_BASE}?${params.toString()}`;
}

export function useExchangeRate() {
    const [rate, setRate] = useState<number>(() => {
        try {
            const cached = Number(localStorage.getItem(CACHE_KEY));
            return Number.isFinite(cached) && cached > 0 ? cached : DEFAULT_RATE;
        } catch {
            return DEFAULT_RATE;
        }
    });
    const [loading, setLoading] = useState(true);

    const refresh = useCallback(async () => {
        setLoading(true);
        try {
            const { exchangeRate } = await subscriptionsAPI.getPlans();
            if (exchangeRate > 0) {
                setRate(exchangeRate);
                try {
                    localStorage.setItem(CACHE_KEY, String(exchangeRate));
                } catch {
                    // ignore storage errors
                }
            }
        } catch {
            // keep cached/default rate
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { refresh(); }, [refresh]);

    return { rate, loading, refresh, sourceUrl: xeUrl() };
}
