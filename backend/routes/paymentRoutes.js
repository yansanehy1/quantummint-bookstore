const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { ussdCallbackLimiter, mobileMoneyWebhookLimiter } = require('../middleware/rateLimiters');

// Exchange Rates (public, no auth required – to avoid CORS issues on frontend)
router.get('/exchange-rate', paymentController.getExchangeRate);
router.get('/exchange-rates', paymentController.getExchangeRates);
router.post('/exchange-proxy', paymentController.proxyExchange);

// Protected: all payment routes require auth
router.post('/deposit', authenticateToken, paymentController.initiateDeposit);
router.post('/withdraw', authenticateToken, paymentController.initiateWithdrawal);

// Stripe Connect OAuth
router.get('/stripe/connect', authenticateToken, paymentController.stripeConnectInit);
router.get('/stripe/callback', paymentController.stripeConnectCallback); // no auth: OAuth redirect
router.delete('/stripe/disconnect', authenticateToken, paymentController.stripeDisconnect);

// Webhooks – no auth, verified by provider signature
// Strict rate limiting to prevent burst/flooding.
router.post('/webhooks/orange', mobileMoneyWebhookLimiter, paymentController.handleMobileMoneyWebhook);
router.post('/webhooks/afrimoney', mobileMoneyWebhookLimiter, paymentController.handleMobileMoneyWebhook);
router.post('/webhooks/qmoney', mobileMoneyWebhookLimiter, paymentController.handleMobileMoneyWebhook);
router.post('/webhooks/stripe', express.raw({ type: 'application/json' }), mobileMoneyWebhookLimiter, paymentController.handleStripeWebhook);

// USSD Callbacks – strict rate limit + HMAC + optional IP allowlist
router.post('/ussd/callback', ussdCallbackLimiter, paymentController.handleUSSDCallback);

module.exports = router;
