// ============================================================
// Payment Controller – All 4 payment methods
// Orange Money, Afrimoney, Qmoney (mobile money) + Stripe Connect
// ============================================================

const asyncHandler = require('../middleware/asyncHandler');
const paymentService = require('../services/paymentService');
const exchangeRateService = require('../services/exchangeRateService');
const { main: logger } = require('../utils/logger');
let stripe;
if (process.env.STRIPE_SECRET_KEY) {
    try {
        stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
    } catch (err) {
        logger.warn('Stripe SDK is unavailable; Stripe webhook verification disabled');
    }
}

// ─── GET /api/payments/exchange-rate ────────────────────────────────────────

exports.getExchangeRate = asyncHandler(async (req, res) => {
    const rate = await exchangeRateService.getRate();
    res.json({ rate, currency: 'SLL', base: 'USD', timestamp: new Date() });
});

// ─── GET /api/payments/exchange-rates ────────────────────────────────────────
// Public endpoint for fetching multiple exchange rates (no CORS issues)

exports.getExchangeRates = asyncHandler(async (req, res) => {
    const { currencies } = req.query;
    const currencyList = currencies 
        ? currencies.split(',').map(c => c.trim().toUpperCase())
        : ['USD', 'EUR', 'GBP', 'NGN', 'KES'];
    
    logger.info(`[PaymentController] Fetching exchange rates for: ${currencyList.join(', ')}`);
    
    const rates = await exchangeRateService.getExchangeRates(currencyList);
    res.json({ 
        rates, 
        baseCurrency: 'SLL',
        timestamp: new Date(),
        cached: true
    });
});

// ─── POST /api/payments/exchange-proxy ───────────────────────────────────────
// Public proxy endpoint for XE.com API calls (avoids CORS on frontend)

exports.proxyExchange = asyncHandler(async (req, res) => {
    const { path, query } = req.body;
    
    if (!path) {
        return res.status(400).json({ 
            error: 'Missing required field: path',
            example: { path: 'convert_from', query: { from: 'USD', to: 'SLL', amount: 1 } }
        });
    }
    
    logger.info(`[PaymentController] Proxying XE.com request: ${path} with query:`, query);
    
    try {
        const result = await exchangeRateService.proxyXERequest(path, query || {});
        res.json(result);
    } catch (err) {
        logger.error(`[PaymentController] XE proxy error: ${err.message}`);
        res.status(503).json({ 
            error: 'Exchange rate proxy unavailable',
            details: err.message 
        });
    }
});

// ─── POST /api/payments/deposit ──────────────────────────────────────────────

exports.initiateDeposit = asyncHandler(async (req, res) => {
    const { method, amount, phoneNumber } = req.body || {};
    const userId = req.user.id;
    logger.info(`[PaymentController] Initiating deposit for user ${userId}: method=${method}, amount=${amount}`);
    const result = await paymentService.initiateDeposit(req, userId, method, amount, phoneNumber);
    res.json(result);
});

// ─── POST /api/payments/withdraw ─────────────────────────────────────────────

exports.initiateWithdrawal = asyncHandler(async (req, res) => {
    const { method, amount, phoneNumber } = req.body || {};
    const userId = req.user.id;
    const userRole = req.user.role;
    logger.info(`[PaymentController] Initiating withdrawal for user ${userId} (${userRole}): method=${method}, amount=${amount}`);
    const result = await paymentService.initiateWithdrawal(req, userId, userRole, method, amount, phoneNumber);
    res.json(result);
});


// ─── Stripe Connect OAuth ─────────────────────────────────────────────────────

exports.stripeConnectInit = (req, res) => {
    const userId = req.user.id;
    logger.info(`[PaymentController] Initializing Stripe Connect for user ${userId}`);
    const connectUrl = paymentService.getStripeConnectUrl(userId);
    res.json({ connectUrl });
};

exports.stripeConnectCallback = asyncHandler(async (req, res) => {
    const { code, state: userId } = req.query;
    logger.info(`[PaymentController] Handling Stripe Connect callback for user ${userId}`);
    await paymentService.handleStripeConnectCallback(req, userId, code);
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    res.redirect(`${frontendUrl}/wallet?stripe=connected`);
});

exports.stripeDisconnect = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    logger.info(`[PaymentController] Disconnecting Stripe account for user ${userId}`);
    await paymentService.disconnectStripeAccount(req, userId);
    res.json({ success: true, message: 'Stripe account disconnected' });
});

// ─── Webhooks ─────────────────────────────────────────────────────────────────

exports.handleMobileMoneyWebhook = asyncHandler(async (req, res) => {
    logger.info('[PaymentController] Received Mobile Money webhook');

    // Project-memory requirement: ALWAYS verify HMAC/static webhook secret for
    // Orange/Afrimoney/QMoney webhooks. Skip verification ONLY in local dev environments
    // where the provider cannot push callbacks — explicitly via LOCAL_WEBHOOK_BYPASS=1.
    const secret = process.env.MOBILE_MONEY_WEBHOOK_SECRET;
    const bypassLocal = process.env.LOCAL_WEBHOOK_BYPASS === '1'
        && (process.env.NODE_ENV || 'development') !== 'production';

    if (!bypassLocal) {
        if (!secret) {
            logger.error('[PaymentController] MOBILE_MONEY_WEBHOOK_SECRET is not configured; rejecting webhook to prevent spoofed credits');
            return res.status(503).json({ error: 'Webhook secret not configured on server.' });
        }
        // Prefer HMAC-SHA256 signature header over plain shared-secret when available.
        const signatureHeader = req.headers['x-mm-signature'];
        if (signatureHeader && typeof signatureHeader === 'string') {
            const crypto = require('crypto');
            const rawBody = (req.rawBody !== undefined && req.rawBody !== null)
                ? req.rawBody
                : JSON.stringify(req.body);
            const expected = crypto
                .createHmac('sha256', secret)
                .update(Buffer.from(String(rawBody), 'utf8'))
                .digest('hex');
            const provided = signatureHeader.startsWith('sha256=')
                ? signatureHeader.slice(7)
                : signatureHeader;
            const safeEqual = (a, b) => {
                if (a.length !== b.length) return false;
                const ab = Buffer.from(a, 'utf8');
                const bb = Buffer.from(b, 'utf8');
                return crypto.timingSafeEqual(ab, bb);
            };
            if (!safeEqual(expected.toLowerCase(), provided.toLowerCase())) {
                logger.warn('[PaymentController] Mobile money HMAC signature mismatch');
                return res.status(401).json({ error: 'Invalid webhook signature' });
            }
        } else {
            const providedSecret = req.headers['x-webhook-secret'];
            const crypto = require('crypto');
            const safeEqual = (a, b) => {
                const ab = Buffer.from(String(a || ''), 'utf8');
                const bb = Buffer.from(String(b || ''), 'utf8');
                if (ab.length !== bb.length) return false;
                return crypto.timingSafeEqual(ab, bb);
            };
            if (!safeEqual(providedSecret, secret)) {
                logger.warn('[PaymentController] Invalid mobile money webhook secret (no HMAC header provided)');
                return res.status(401).json({ error: 'Invalid webhook secret' });
            }
        }
    }

    const result = await paymentService.handleMobileMoneyWebhook(req, req.body);
    res.json(result);
});

exports.handleStripeWebhook = asyncHandler(async (req, res) => {
    logger.info('[PaymentController] Received Stripe webhook');
    // Stripe webhooks must always be verified if this endpoint is exposed.
    // Never accept unverified events (this is a common webhook spoofing vulnerability).
    if (!process.env.STRIPE_WEBHOOK_SECRET) {
        logger.error('[PaymentController] STRIPE_WEBHOOK_SECRET not configured');
        return res.status(503).json({ error: 'Stripe webhook secret not configured' });
    }
    if (!stripe) {
        logger.error('[PaymentController] Stripe SDK unavailable');
        return res.status(503).json({ error: 'Stripe SDK unavailable; cannot verify webhook signature' });
    }

    let event;
    const rawBody = req.body;

    const sig = req.headers['stripe-signature'];
    if (!sig) {
        logger.warn('[PaymentController] Stripe-Signature header missing');
        return res.status(400).json({ error: 'Stripe-Signature header missing' });
    }

    try {
        event = stripe.webhooks.constructEvent(rawBody, sig, process.env.STRIPE_WEBHOOK_SECRET);
    } catch (err) {
        logger.error('[PaymentController] Invalid Stripe signature:', err.message);
        return res.status(400).json({ error: 'Invalid Stripe signature' });
    }

    const result = await paymentService.handleStripeWebhook(req, event);
    res.json(result);
});

// ─── USSD Callback ────────────────────────────────────────────────────────────

exports.handleUSSDCallback = asyncHandler(async (req, res) => {
    const { phone_number, amount, external_ref, status } = req.body;
    logger.info(`[PaymentController] Received USSD top-up callback for ${phone_number}: ${amount} SLE`);

    // ── 1. Provider authentication (MANDATORY except explicit local dev bypass ──
    const secret = process.env.USSD_WEBHOOK_SECRET;
    const bypassLocal = process.env.LOCAL_WEBHOOK_BYPASS === '1'
        && (process.env.NODE_ENV || 'development') !== 'production';
    if (!bypassLocal) {
        if (!secret) {
            logger.error('[USSD Callback] USSD_WEBHOOK_SECRET missing — rejecting to prevent free-money attacks');
            return res.status(503).json({ error: 'Server webhook secret not configured.' });
        }
        const crypto = require('crypto');
        const safeEqual = (a, b) => {
            const ab = Buffer.from(String(a || ''), 'utf8');
            const bb = Buffer.from(String(b || ''), 'utf8');
            if (ab.length !== bb.length) return false;
            return crypto.timingSafeEqual(ab, bb);
        };

        const signatureHeader = req.headers['x-ussd-signature'] || req.headers['x-ussd-hmac'];
        if (signatureHeader && typeof signatureHeader === 'string') {
            const rawBody = (req.rawBody !== undefined && req.rawBody !== null)
                ? req.rawBody
                : JSON.stringify(req.body);
            const expected = crypto
                .createHmac('sha256', secret)
                .update(Buffer.from(String(rawBody), 'utf8'))
                .digest('hex');
            const provided = signatureHeader.startsWith('sha256=')
                ? signatureHeader.slice(7)
                : String(signatureHeader);
            if (!safeEqual(expected.toLowerCase(), provided.toLowerCase())) {
                logger.warn('[USSD Callback] HMAC signature mismatch');
                return res.status(401).json({ error: 'Invalid webhook signature' });
            }
        } else {
            const providedSecret = req.headers['x-ussd-secret'] || req.headers['x-webhook-secret'];
            if (!safeEqual(providedSecret, secret)) {
                logger.warn('[USSD Callback] Static secret mismatch');
                return res.status(401).json({ error: 'Invalid webhook secret' });
            }
        }

        // 2. (Optional) IP allowlist if configured
        const allowlistEnv = (process.env.USSD_IP_ALLOWLIST || '').trim();
        if (allowlistEnv.length > 0) {
            const allowed = allowlistEnv.split(',').map(s => s.trim()).filter(Boolean);
            const clientIp = (req.headers['x-forwarded-for'] || req.ip || '').toString().split(',')[0].trim();
            if (!allowed.includes(clientIp)) {
                logger.warn(`[USSD Callback] Client IP ${clientIp} not on USSD_IP_ALLOWLIST`);
                return res.status(403).json({ error: 'Forbidden' });
            }
        }
    }

    // 3. Input validation
    if (!phone_number || typeof phone_number !== 'string') {
        return res.status(400).json({ error: 'phone_number is required' });
    }
    const amountNum = Number(amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
        return res.status(400).json({ error: 'amount must be a positive number' });
    }
    if (amountNum > 500_000) {
        return res.status(400).json({ error: 'amount exceeds allowed USSD top-up cap' });
    }
    if (!external_ref || typeof external_ref !== 'string' || external_ref.length > 128) {
        return res.status(400).json({ error: 'external_ref is required' });
    }

    // 4. Optional provider status gate: only SUCCESS status should credit wallet
    const statusOk = !status || String(status).toLowerCase() === 'success' || String(status).toLowerCase() === 'completed';
    if (!statusOk) {
        logger.info(`[USSD Callback] external_ref=${external_ref} reported non-success status "${status}", skipping credit.`);
        return res.status(200).json({ success: true, status: 'ignored', message: 'Non-success status; no credit applied.' });
    }

    // Then credit the wallet
    const result = await paymentService.processUSSDTopup(req, phone_number, amount, external_ref);
    res.json(result);
});
