const rateLimit = require('express-rate-limit');

const refundSubmitLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: parseInt(process.env.REFUND_SUBMIT_MAX_PER_HOUR, 10) || 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many refund requests. Please try again later.' },
    keyGenerator: (req) => req.user?.id || req.ip,
});

const refundAdminLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: parseInt(process.env.REFUND_ADMIN_MAX_PER_WINDOW, 10) || 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many admin refund actions. Please slow down.' },
    keyGenerator: (req) => req.user?.id || req.ip,
});

// Strict limiter for USSD callbacks: this endpoint credits wallet balance,
// so any accidental burst (or abuse) is costly.
const ussdCallbackLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: parseInt(process.env.USSD_CALLBACK_MAX_PER_MINUTE, 10) || 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many USSD callbacks. Please slow down.' },
    keyGenerator: (req) => {
        // Bucket by explicit provider ID or IP
        const providerId = req.headers['x-ussd-provider'] || req.headers['x-forwarded-for'] || req.ip;
        return String(providerId);
    },
});

// Mobile-money webhooks: per-IP strict limit, combined with HMAC/secret auth.
const mobileMoneyWebhookLimiter = rateLimit({
    windowMs: 5 * 60 * 1000, // 5 minutes
    max: parseInt(process.env.MOBILE_MONEY_WEBHOOK_MAX_PER_5MIN, 10) || 200,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many webhook calls.' },
    keyGenerator: (req) => String(req.ip),
});

module.exports = {
    refundSubmitLimiter,
    refundAdminLimiter,
    ussdCallbackLimiter,
    mobileMoneyWebhookLimiter,
};
