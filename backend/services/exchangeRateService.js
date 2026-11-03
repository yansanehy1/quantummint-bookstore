/**
 * Dynamic Exchange Rate Service
 *
 * Fetches the live USD → SLL exchange rate from an external provider and caches
 * it in memory for a configurable TTL.  If the fetch fails for any reason the
 * service falls back to the value in FALLBACK_SLL_TO_USD (env var) or the
 * compile-time default of 59 SLL/USD.
 *
 * Supported providers:
 *   - exchangerate.host (free, no API key required) - DEFAULT
 *   - XE.com (EXCHANGE_RATE_PROVIDER=xe, requires XE_API_KEY env var)
 * 
 * Override with EXCHANGE_RATE_API_URL env var to point at a different endpoint
 * that returns JSON with a numeric `result` field representing SLL per 1 USD.
 *
 * Exports:
 *   getRate()                         → Promise<number>   — SLL per 1 USD
 *   convertSLLtoUSD(sll)             → Promise<number>
 *   convertUSDtoSLL(usd)             → Promise<number>
 *   getExchangeRates(currencies)     → Promise<object>   — rates for multiple currencies
 *   proxyXERequest(path, query)      → Promise<object>   — proxy to XE.com API
 */

const fetch = require('node-fetch');
const { main: logger } = require('../utils/logger');

// ─── Configuration ────────────────────────────────────────────────────────────

const FALLBACK_RATE = parseFloat(process.env.FALLBACK_SLL_TO_USD) || 59;
const CACHE_TTL_MS  = parseInt(process.env.EXCHANGE_RATE_CACHE_TTL_MS, 10) || 60 * 60 * 1000; // 1 hour

// Provider configuration
const PROVIDER = (process.env.EXCHANGE_RATE_PROVIDER || 'exchangerate').toLowerCase();
const XE_API_KEY = process.env.XE_API_KEY || '';

// Default provider: exchangerate.host converts 1 USD → SLL
const DEFAULT_API_URL =
    'https://api.exchangerate.host/convert?from=USD&to=SLL&amount=1';

const API_URL = process.env.EXCHANGE_RATE_API_URL || DEFAULT_API_URL;

// ─── In-memory cache ──────────────────────────────────────────────────────────

let _cachedRate      = null;  // number | null
let _cacheTimestamp  = 0;     // epoch ms of last successful fetch

// ─── Internal helpers ─────────────────────────────────────────────────────────

/**
 * Fetch from XE.com API (with authentication)
 * @returns {Promise<number>} SLL per USD
 */
async function _fetchFromXE() {
    if (!XE_API_KEY) {
        throw new Error('XE_API_KEY environment variable not configured');
    }

    const controller = new AbortController();
    const timeout    = setTimeout(() => controller.abort(), 8000); // 8 s timeout

    try {
        const auth = Buffer.from(`${XE_API_KEY}:`).toString('base64');
        const response = await fetch('https://api.xe.com/v1/convert_from?from=USD&to=SLL&amount=1', {
            headers: {
                'Authorization': `Basic ${auth}`,
                'Accept': 'application/json'
            },
            signal: controller.signal
        });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status} from XE.com API`);
        }

        const data = await response.json();
        
        // XE.com returns { from: 'USD', to: 'SLL', amount: 1, timestamp: ..., rates: [{ mid: <rate> }] }
        const rate = data.rates?.[0]?.mid;
        if (!rate || isNaN(rate) || rate <= 0) {
            throw new Error(`Invalid rate from XE.com: ${JSON.stringify(data)}`);
        }

        return rate;
    } finally {
        clearTimeout(timeout);
    }
}

/**
 * Fetch the rate from the remote API.
 * Supports multiple providers (exchangerate.host, XE.com)
 * Returns the rate on success, throws on failure.
 */
async function _fetchRemoteRate() {
    const controller = new AbortController();
    const timeout    = setTimeout(() => controller.abort(), 8000); // 8 s timeout

    try {
        // Use provider-specific fetch
        if (PROVIDER === 'xe' || (PROVIDER === 'exchangerate' && API_URL.includes('xe.com'))) {
            return await _fetchFromXE();
        }

        // Default: exchangerate.host
        const response = await fetch(API_URL, { signal: controller.signal });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status} from exchange rate API`);
        }

        const data = await response.json();

        // exchangerate.host returns { result: <number>, ... }
        // A custom endpoint may return { rate: <number> } — support both
        const rate = parseFloat(data.result ?? data.rate);
        if (isNaN(rate) || rate <= 0) {
            throw new Error(`Invalid rate value received: ${JSON.stringify(data)}`);
        }

        return rate;
    } finally {
        clearTimeout(timeout);
    }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Returns the current SLL/USD exchange rate.
 * Uses the in-memory cache; refreshes when stale.
 * Falls back to FALLBACK_RATE if the remote fetch fails.
 */
exports.getRate = async function getRate() {
    const now = Date.now();

    if (_cachedRate !== null && (now - _cacheTimestamp) < CACHE_TTL_MS) {
        return _cachedRate;
    }

    try {
        const rate = await _fetchRemoteRate();
        _cachedRate     = rate;
        _cacheTimestamp = now;
        logger.info(`Exchange rate refreshed: 1 USD = ${rate} SLL`);
        return rate;
    } catch (err) {
        logger.warn(`Exchange rate fetch failed (using fallback ${FALLBACK_RATE}): ${err.message}`);
        // Return stale cache if available, otherwise fallback
        return _cachedRate !== null ? _cachedRate : FALLBACK_RATE;
    }
};

/**
 * Converts a SLL amount to USD using the live rate.
 * @param {number} sll
 * @returns {Promise<number>}
 */
exports.convertSLLtoUSD = async function convertSLLtoUSD(sll) {
    const rate = await exports.getRate();
    return parseFloat((sll / rate).toFixed(4));
};

/**
 * Converts a USD amount to SLL using the live rate.
 * @param {number} usd
 * @returns {Promise<number>}
 */
exports.convertUSDtoSLL = async function convertUSDtoSLL(usd) {
    const rate = await exports.getRate();
    return Math.round(usd * rate);
};

/**
 * Get exchange rates for multiple currency pairs.
 * Returns a map of rates for all requested pairs
 * @param {string[]} currencies - Array of currency codes (e.g., ['USD', 'EUR', 'GBP'])
 * @returns {Promise<object>} Map of rates for each currency to SLL
 */
exports.getExchangeRates = async function getExchangeRates(currencies = ['USD', 'EUR', 'GBP']) {
    const rates = {};
    
    try {
        for (const currency of currencies) {
            if (currency === 'SLL') {
                rates.SLL = 1;
                continue;
            }
            
            const rate = await _fetchCurrencyRate(currency);
            rates[currency] = rate;
        }
        
        return rates;
    } catch (err) {
        logger.warn(`Failed to fetch multiple exchange rates: ${err.message}`);
        // Return partial rates with fallback for USD
        return { USD: FALLBACK_RATE, ...rates };
    }
};

/**
 * Fetch rate for a single currency pair from USD to specified currency
 * @param {string} currency - Target currency code
 * @returns {Promise<number>}
 */
async function _fetchCurrencyRate(currency) {
    if (currency === 'SLL') return 1;
    
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    
    try {
        if (PROVIDER === 'xe' && XE_API_KEY) {
            const auth = Buffer.from(`${XE_API_KEY}:`).toString('base64');
            const response = await fetch(
                `https://api.xe.com/v1/convert_from?from=USD&to=${currency}&amount=1`,
                {
                    headers: {
                        'Authorization': `Basic ${auth}`,
                        'Accept': 'application/json'
                    },
                    signal: controller.signal
                }
            );
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            return data.rates?.[0]?.mid || 1;
        }

        // Default: exchangerate.host
        const response = await fetch(
            `https://api.exchangerate.host/convert?from=USD&to=${currency}&amount=1`,
            { signal: controller.signal }
        );
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        return data.result || 1;
    } finally {
        clearTimeout(timeout);
    }
}

// Strict allowlist of XE.com API paths the proxy is allowed to relay to.
// Prevents SSRF-style path traversal/upstream endpoint abuse.
const XE_ALLOWED_PATHS = Object.freeze(new Set([
    'convert_from',
    'convert_to',
    'historic_rate',
    'currencies',
]));

function isValidXeSegment(value) {
    // Only allow simple "resource" identifiers: letters, numbers, underscore, hyphen.
    return typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);
}

/**
 * Proxy request to XE.com API (for frontend access without CORS issues)
 * @param {string} path - API path (e.g., 'convert_from') — restricted to allowlist
 * @param {object} query - Query parameters
 * @returns {Promise<object>}
 */
exports.proxyXERequest = async function proxyXERequest(path, query) {
    if (!XE_API_KEY) {
        throw new Error('XE.com API key not configured');
    }
    if (!isValidXeSegment(path) || !XE_ALLOWED_PATHS.has(path)) {
        throw new Error(`XE proxy path "${path}" is not allowed`);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
        // Sanitize query parameter keys to a safe alphabet.
        const safeQuery = {};
        if (query && typeof query === 'object') {
            for (const [k, v] of Object.entries(query)) {
                if (!/^[A-Za-z0-9_-]{1,32}$/.test(k)) continue;
                safeQuery[k] = v;
            }
        }
        const queryString = new URLSearchParams(safeQuery).toString();
        const url = `https://api.xe.com/v1/${path}?${queryString}`;
        const auth = Buffer.from(`${XE_API_KEY}:`).toString('base64');

        const response = await fetch(url, {
            headers: {
                'Authorization': `Basic ${auth}`,
                'Accept': 'application/json'
            },
            signal: controller.signal
        });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status} from XE.com API`);
        }

        return await response.json();
    } finally {
        clearTimeout(timeout);
    }
};

/** @internal — reset in-memory cache (for tests only) */
exports._resetCacheForTests = function _resetCacheForTests() {
    _cachedRate = null;
    _cacheTimestamp = 0;
};
