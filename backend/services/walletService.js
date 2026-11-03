const { User, Transaction, Wallet } = require('../models');
const { main: logger } = require('../utils/logger');
const exchangeRateService = require('./exchangeRateService');

// Column whitelist retained for backward compatibility but the canonical accounting
// source of truth is now the Wallet model. The helper below is ONLY for legacy code paths.
const USER_BALANCE_COLUMNS = Object.freeze({
    USD: 'usdBalance',
    SLL: 'sllBalance',
});

// Canonical: credit the user's Wallet (availableBalance) — the single source of truth.
// Used by admin refunds, referral bonuses, and any flow that needs to give funds.
async function creditWalletAvailable(sequelize, userId, amount, currency) {
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
        throw new Error('Invalid credit amount (must be > 0)');
    }
    const normalizedCurrency = String(currency || 'SLE').toUpperCase();
    if (!['SLE', 'SLL', 'USD'].includes(normalizedCurrency)) {
        throw new Error(`Unsupported currency: ${currency}`);
    }
    const t = await sequelize.transaction();
    try {
        let wallet = await Wallet.findOne({
            where: { userId },
            lock: t.LOCK.UPDATE,
            transaction: t,
        });
        if (!wallet) {
            wallet = await Wallet.create({
                userId,
                availableBalance: 0,
                escrowBalance: 0,
                currency: normalizedCurrency === 'USD' ? 'USD' : 'SLE',
            }, { transaction: t });
        }
        wallet.availableBalance = parseFloat(wallet.availableBalance) + amountNum;
        await wallet.save({ transaction: t });
        await t.commit();
        return wallet;
    } catch (err) {
        await t.rollback();
        throw err;
    }
}

exports.getBalance = async (req, userId) => {
    let wallet = await Wallet.findOne({ where: { userId } });
    
    if (!wallet) {
        // Create wallet if it doesn't exist (Lazy initialization)
        wallet = await Wallet.create({
            userId,
            availableBalance: 0,
            escrowBalance: 0,
            currency: 'SLE'
        });
    }

    return {
        available_balance: parseFloat(wallet.availableBalance),
        escrow_balance: parseFloat(wallet.escrowBalance),
        currency: wallet.currency
    };
};

exports.topup = async (req, userId, { amount, provider }) => {
    const sequelize = req.app.get('sequelize');
    const t = await sequelize.transaction();

    try {
        let wallet = await Wallet.findOne({ where: { userId }, lock: t.LOCK.UPDATE, transaction: t });
        
        if (!wallet) {
            wallet = await Wallet.create({
                userId,
                availableBalance: 0,
                escrowBalance: 0,
                currency: 'SLE'
            }, { transaction: t });
        }

        const amountNum = parseFloat(amount);
        if (!Number.isFinite(amountNum) || amountNum <= 0) {
            throw new Error('Top-up amount must be a positive number');
        }
        // Do NOT credit balance yet — we are only initiating the deposit request.
        // Balance credit only happens after the provider confirms via webhook.
        // This prevents "free money" bugs where the user got credited but the
        // mobile-money/USSD provider declined the transaction on their side.
        await Transaction.create({
            userId,
            walletId: wallet.id,
            amount: amountNum,
            type: 'deposit',
            currency: wallet.currency,
            paymentMethod: provider,
            status: 'processing',
            description: `Top-up initiated via ${provider}; waiting for provider callback`
        }, { transaction: t });

        await t.commit();
        return {
            success: true,
            message: 'Payment initiated. User will receive a USSD push prompt.',
            status: 'processing',
            available_balance: wallet.availableBalance,
        };
    } catch (error) {
        await t.rollback();
        throw error;
    }
};

exports.getTransactions = async (req, userId, opts = {}) => {
    const { page = 1, limit = 20, type, method, status } = opts;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, parseInt(limit, 10) || 20);
    const offset = (pageNum - 1) * limitNum;

    const where = { userId };
    if (type) where.type = type;
    if (method) where.paymentMethod = method;
    if (status) where.status = status;

    const { count, rows: transactions } = await Transaction.findAndCountAll({
        where,
        order: [['createdAt', 'DESC']],
        limit: limitNum,
        offset
    });

    return {
        transactions,
        pagination: { page: pageNum, limit: limitNum, total: count, pages: Math.ceil(count / limitNum) }
    };
};

// Internal helper: atomically credit a wallet using a SQL increment
// to eliminate the read-then-write race condition.
// NOTE: This helper writes to the LEGACY User.{usdBalance,sllBalance} columns.
// Most callers should use creditWalletAvailable() which writes to the Wallet model.
// Retained only for subscription worker + backward-compat paths.
exports.creditWallet = async (sequelize, userId, amount, currency) => {
    const currencyKey = String(currency || 'SLL').toUpperCase();
    const field = USER_BALANCE_COLUMNS[currencyKey];
    if (!field) {
        throw new Error(`Unsupported currency for creditWallet legacy path: ${currency}`);
    }
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) throw new Error('Invalid credit amount');

    const [, meta] = await sequelize.query(
        `UPDATE Users SET \`${field}\` = \`${field}\` + ? WHERE id = ?`,
        { replacements: [amountNum, userId] }
    );

    // Both MySQL and SQLite expose the row count on the result metadata
    const affectedRows = (meta && (meta.affectedRows ?? meta.rowCount)) ?? 0;
    if (affectedRows === 0) throw new Error('User not found or balance update failed');
};

exports.creditWalletAvailable = creditWalletAvailable;
