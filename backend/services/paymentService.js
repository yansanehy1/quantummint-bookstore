const { uuidv4 } = require('../utils/id');
const { main: logger } = require('../utils/logger');
const walletService = require('./walletService');
const axios = require('axios');
const { Wallet, Transaction, User, sequelize, Referral } = require('../models');

/**
 * Mobile Money API Integration (Mock/Stub for specific providers).
 * In production, these would use actual provider SDKs or API endpoints.
 */
const MOBILE_MONEY_PROVIDERS = {
    orange: {
        apiUrl: process.env.ORANGE_MONEY_API_URL || 'https://api.orange.com/money/sl/v1',
        apiKey: process.env.ORANGE_MONEY_API_KEY
    },
    afrimoney: {
        apiUrl: process.env.AFRIMONEY_API_URL || 'https://api.afrimoney.sl/v1',
        apiKey: process.env.AFRIMONEY_API_KEY
    }
};

async function callMobileMoneyAPI(provider, data) {
    const config = MOBILE_MONEY_PROVIDERS[provider];
    if (!config || !config.apiKey) {
        logger.warn(`[PaymentService] API Key missing for ${provider}. Simulating successful request.`);
        return { success: true, message: 'Simulated API Success' };
    }

    try {
        const response = await axios.post(`${config.apiUrl}/request-payment`, data, {
            headers: { 'Authorization': `Bearer ${config.apiKey}` }
        });
        return response.data;
    } catch (error) {
        logger.error(`[PaymentService] ${provider} API Error:`, error.message);
        throw new Error(`${provider} payment failed: ${error.message}`);
    }
}

const PAYMENT_CONFIGS = {
    orange_money: { currency: 'SLL', minDeposit: 10, maxDeposit: 500000, minWithdrawal: 50, maxWithdrawal: 1000000, depositFee: 0, withdrawalFee: 0 },
    afrimoney: { currency: 'SLL', minDeposit: 10, maxDeposit: 750000, minWithdrawal: 50, maxWithdrawal: 1500000, depositFee: 0, withdrawalFee: 0 },
    qmoney: { currency: 'SLL', minDeposit: 10, maxDeposit: 1000000, minWithdrawal: 50, maxWithdrawal: 2000000, depositFee: 0, withdrawalFee: 0 },
    stripe: { currency: 'USD', minDeposit: 1, maxDeposit: 10000, minWithdrawal: 5, maxWithdrawal: null, depositFee: 2.9, depositFeeFixed: 0.30, withdrawalFee: 5 },
    ussd: { currency: 'SLE', minDeposit: 1, maxDeposit: 1000, minWithdrawal: 50, maxWithdrawal: 1000, depositFee: 0, withdrawalFee: 0 },
};

function validateAmount(method, amount, direction) {
    const cfg = PAYMENT_CONFIGS[method];
    if (!cfg) throw new Error('Invalid payment method');
    const min = direction === 'deposit' ? cfg.minDeposit : cfg.minWithdrawal;
    const max = direction === 'deposit' ? cfg.maxDeposit : cfg.maxWithdrawal;
    if (amount < min) throw new Error(`Minimum ${direction} is ${cfg.currency === 'SLL' ? 'Le' : '$'} ${min.toLocaleString()}`);
    if (max && amount > max) throw new Error(`Maximum ${direction} is ${cfg.currency === 'SLL' ? 'Le' : '$'} ${max.toLocaleString()}`);
}

function calcDepositFee(method, amount) {
    const cfg = PAYMENT_CONFIGS[method];
    if (method === 'stripe') {
        const fee = parseFloat(((amount * cfg.depositFee) / 100 + cfg.depositFeeFixed).toFixed(4));
        return { fee, totalCharged: parseFloat((amount + fee).toFixed(4)) };
    }
    return { fee: 0, totalCharged: amount };
}

function calcWithdrawalFee(method, amount) {
    const cfg = PAYMENT_CONFIGS[method];
    if (method === 'stripe') {
        const fee = parseFloat(((amount * cfg.withdrawalFee) / 100).toFixed(4));
        return { fee, netAmount: parseFloat((amount - fee).toFixed(4)) };
    }
    return { fee: 0, netAmount: amount };
}

function getSequelizeFromReq(req) {
    return req.app.get('sequelize');
}

// create transaction row in database
async function createTransactionInDB(data) {
    const { userId, type, amount, currency, paymentMethod, platformFee, externalRef, phoneNumber, description, walletId } = data;
    return await Transaction.create({
        id: uuidv4(),
        userId,
        walletId,
        type,
        amount,
        currency,
        paymentMethod,
        platformFee,
        externalRef,
        phoneNumber,
        description,
        status: 'processing'
    });
}

exports.initiateDeposit = async (req, userId, method, amount, phoneNumber) => {
    if (!PAYMENT_CONFIGS[method]) throw new Error('Invalid payment method');
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) throw new Error('Invalid amount');
    validateAmount(method, amountNum, 'deposit');

    if (method !== 'stripe' && !phoneNumber) {
        throw new Error('Phone number is required for mobile money deposits');
    }

    const wallet = await Wallet.findOne({ where: { userId } });
    if (!wallet) throw new Error('Wallet not found');

    const { fee } = calcDepositFee(method, amountNum);
    const externalRef = `QM-${Date.now()}-${uuidv4().slice(0, 8).toUpperCase()}`;
    const txCurrency = PAYMENT_CONFIGS[method].currency;

    await createTransactionInDB({
        userId,
        walletId: wallet.id,
        type: 'deposit',
        amount: amountNum,
        currency: txCurrency,
        paymentMethod: method,
        platformFee: fee,
        externalRef,
        phoneNumber,
        description: `${txCurrency === 'SLL' ? 'Le' : '$'} ${amountNum.toLocaleString()} via ${method.replace(/_/g, ' ')}`
    });

    if (method !== 'stripe') {
        const provider = method === 'orange_money' ? 'orange' : 'afrimoney';
        const apiResult = await callMobileMoneyAPI(provider, {
            amount: amountNum,
            phoneNumber,
            reference: externalRef
        });

        return { 
            success: true, 
            externalRef, 
            message: apiResult.message || `Payment request sent to ${phoneNumber}. Please approve the USSD prompt on your phone.`, 
            amount: amountNum, 
            currency: txCurrency, 
            fee, 
            status: 'processing' 
        };
    }

    return { success: true, externalRef, message: 'Stripe payment initiated. Complete the card form.', amount: amountNum, currency: 'USD', fee, status: 'processing' };
};

exports.initiateWithdrawal = async (req, userId, userRole, method, amount, phoneNumber) => {
    if (!PAYMENT_CONFIGS[method]) throw new Error('Invalid payment method');
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) throw new Error('Invalid amount');
    validateAmount(method, amountNum, 'withdrawal');

    const txCurrency = PAYMENT_CONFIGS[method].currency;

    const wallet = await Wallet.findOne({ where: { userId } });
    if (!wallet) throw new Error('Wallet not found');

    if (txCurrency === 'SLL' && wallet.availableBalance < amountNum) {
        throw new Error(`Insufficient SLL balance. Available: Le ${parseFloat(wallet.availableBalance).toLocaleString()}`);
    }

    if (method === 'stripe') {
        const { Seller } = require('../models');
        const seller = await Seller.findOne({ where: { userId } });
        if (!seller || !seller.stripeAccountId) {
            throw new Error('No connected Stripe account. Please connect Stripe first.');
        }
    }

    const { fee, netAmount } = calcWithdrawalFee(method, amountNum);
    const externalRef = `QM-WD-${Date.now()}-${uuidv4().slice(0, 8).toUpperCase()}`;

    const t = await sequelize.transaction();
    try {
        wallet.availableBalance = parseFloat(wallet.availableBalance) - amountNum;
        await wallet.save({ transaction: t });

        await createTransactionInDB({
            userId,
            walletId: wallet.id,
            type: 'withdrawal',
            amount: -amountNum,
            currency: txCurrency,
            paymentMethod: method,
            platformFee: fee,
            externalRef,
            phoneNumber,
            description: `${userRole.toUpperCase()} Withdrawal of ${txCurrency === 'SLL' ? 'Le' : '$'} ${amountNum.toLocaleString()} via ${method.replace(/_/g, ' ')}`
        }, { transaction: t });

        await t.commit();
    } catch (err) {
        await t.rollback();
        throw err;
    }

    return {
        success: true,
        externalRef,
        message: method === 'stripe'
            ? `$${netAmount.toFixed(2)} will be transferred to your Stripe account (5% platform fee applied).`
            : `Le ${netAmount.toLocaleString()} is being sent to ${phoneNumber}. This is instant.`,
        grossAmount: amountNum,
        platformFee: fee,
        netAmount,
        currency: txCurrency,
        status: 'processing',
    };
};

exports.handleMobileMoneyWebhook = async (req, payload) => {
    const { reference, status, amount } = payload || {};
    if (!reference || !status) throw new Error('Invalid webhook payload');

    const txStatus = status === 'SUCCESS' || status === 'SUCCESSFUL' ? 'completed' : 'failed';

    const t = await sequelize.transaction();
    try {
        const tx = await Transaction.findOne({ where: { externalRef: reference }, lock: t.LOCK.UPDATE, transaction: t });
        if (!tx) throw new Error('Transaction not found');

        if (tx.status !== 'processing') {
            await t.rollback();
            return { received: true, alreadyProcessed: true };
        }

        tx.status = txStatus;
        await tx.save({ transaction: t });

        if (txStatus === 'completed' && tx.type === 'deposit') {
            const wallet = await Wallet.findByPk(tx.walletId, { lock: t.LOCK.UPDATE, transaction: t });
            if (wallet) {
                wallet.availableBalance = parseFloat(wallet.availableBalance) + parseFloat(tx.amount);
                await wallet.save({ transaction: t });

                // Check for pending referral bonus on first top-up
                await triggerReferralBonus(tx.userId, wallet, t);
            }
        }

        await t.commit();
        return { received: true };
    } catch (err) {
        await t.rollback();
        throw err;
    }
};

/**
 * Trigger referral bonuses for both referrer and referred user
 */
async function triggerReferralBonus(userId, referredWallet, transaction) {
    const referral = await Referral.findOne({
        where: { referredId: userId, status: 'pending' },
        lock: transaction.LOCK.UPDATE,
        transaction
    });

    if (referral) {
        const referrerWallet = await Wallet.findOne({
            where: { userId: referral.referrerId },
            lock: transaction.LOCK.UPDATE,
            transaction
        });

        if (referrerWallet) {
            referrerWallet.availableBalance = parseFloat(referrerWallet.availableBalance) + parseFloat(referral.rewardAmount);
            await referrerWallet.save({ transaction });

            await Transaction.create({
                id: uuidv4(),
                userId: referral.referrerId,
                walletId: referrerWallet.id,
                type: 'referral_bonus',
                amount: referral.rewardAmount,
                currency: referrerWallet.currency,
                status: 'completed',
                description: `Referral bonus for user ${userId}`
            }, { transaction });

            await referral.update({ status: 'completed' }, { transaction });
            logger.info(`[Referral] Paid ${referral.rewardAmount} SLE bonus to user ${referral.referrerId} for referring ${userId}`);

            // DUAL-REWARD LOGIC: Also give a welcome bonus to the New User (Referee)
            referredWallet.availableBalance = parseFloat(referredWallet.availableBalance) + parseFloat(referral.rewardAmount);
            await referredWallet.save({ transaction });

            await Transaction.create({
                id: uuidv4(),
                userId,
                walletId: referredWallet.id,
                type: 'referral_bonus',
                amount: referral.rewardAmount,
                currency: referredWallet.currency,
                status: 'completed',
                description: 'Welcome bonus from referral code'
            }, { transaction });
        }
    }
}

exports.handleStripeWebhook = async (req, event) => {
    if (event.type === 'payment_intent.succeeded') {
        const pi = event.data.object;
        const reference = pi.metadata?.externalRef;
        
        const t = await sequelize.transaction();
        try {
            const tx = await Transaction.findOne({ where: { externalRef: reference }, lock: t.LOCK.UPDATE, transaction: t });
            if (tx && tx.status === 'processing') {
                tx.status = 'completed';
                await tx.save({ transaction: t });

                const wallet = await Wallet.findByPk(tx.walletId, { lock: t.LOCK.UPDATE, transaction: t });
                if (wallet) {
                    wallet.availableBalance = parseFloat(wallet.availableBalance) + parseFloat(tx.amount);
                    await wallet.save({ transaction: t });

                    // Trigger referral bonus on successful Stripe deposit too
                    await triggerReferralBonus(tx.userId, wallet, t);
                }
            }
            await t.commit();
        } catch (err) {
            await t.rollback();
            throw err;
        }
    } else if (event.type === 'payment_intent.payment_failed') {
        const pi = event.data.object;
        await Transaction.update({ status: 'failed' }, { where: { externalRef: pi.metadata?.externalRef } });
    }
    return { received: true };
};

exports.processUSSDTopup = async (req, phone_number, amount, external_ref) => {
    const t = await sequelize.transaction();
    try {
        const user = await User.findOne({ where: { phoneNumber: phone_number }, transaction: t });
        if (!user) throw new Error('User not found');

        const wallet = await Wallet.findOne({ where: { userId: user.id }, lock: t.LOCK.UPDATE, transaction: t });
        if (!wallet) throw new Error('Wallet not found');

        // Check for idempotency
        const existingTx = await Transaction.findOne({ where: { externalRef: external_ref }, transaction: t });
        if (existingTx) {
            await t.rollback();
            return { success: true, alreadyProcessed: true };
        }

        const amountNum = parseFloat(amount);
        wallet.availableBalance = parseFloat(wallet.availableBalance) + amountNum;
        await wallet.save({ transaction: t });

        await Transaction.create({
            id: uuidv4(),
            userId: user.id,
            walletId: wallet.id,
            amount: amountNum,
            type: 'deposit',
            currency: 'SLE',
            paymentMethod: 'ussd',
            externalRef: external_ref,
            status: 'completed',
            description: 'USSD Top-up'
        }, { transaction: t });

        // Trigger referral bonus on USSD top-up
        await triggerReferralBonus(user.id, wallet, t);

        await t.commit();
        return { success: true, new_balance: wallet.availableBalance };
    } catch (err) {
        await t.rollback();
        throw err;
    }
};

// Stripe Connect helpers
exports.getStripeConnectUrl = (userId) => {
    let STRIPE_CLIENT_ID = process.env.STRIPE_CLIENT_ID;
    if (!STRIPE_CLIENT_ID) {
        if ((process.env.NODE_ENV || '').toLowerCase() === 'production') {
            throw new Error('STRIPE_CLIENT_ID must be set in production');
        }
        logger.warn('STRIPE_CLIENT_ID is not set; using placeholder for development only');
        STRIPE_CLIENT_ID = 'ca_placeholder';
    }
    const REDIRECT_URI = `${process.env.BACKEND_URL || 'http://localhost:3000'}/api/payments/stripe/callback`;
    return `https://connect.stripe.com/oauth/authorize?response_type=code&client_id=${STRIPE_CLIENT_ID}&scope=read_write&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&state=${userId}`;
};

exports.handleStripeConnectCallback = async (req, userId, code) => {
    if (!code || !userId) throw new Error('Missing OAuth parameters');

    const isProduction = (process.env.NODE_ENV || '').toLowerCase() === 'production';
    const stripeSecret = process.env.STRIPE_SECRET_KEY;

    let stripeAccountId;

    if (isProduction && stripeSecret) {
        try {
            const stripe = require('stripe')(stripeSecret);
            const response = await stripe.oauth.token({
                grant_type: 'authorization_code',
                code,
            });
            stripeAccountId = response.stripe_user_id;
        } catch (error) {
            logger.error('[PaymentService] Stripe Connect OAuth Error:', error.message);
            throw new Error('Failed to connect Stripe account');
        }
    } else {
        logger.warn('[PaymentService] Using Stripe Connect stub for development');
        stripeAccountId = `acct_${code.slice(0, 16)}`;
    }

    const sequelize = getSequelizeFromReq(req);
    await sequelize.query(
        `INSERT INTO PaymentMethods (id, userId, type, stripeAccountId, stripeConnectedAt, isDefault, isActive)
       VALUES (UUID(), ?, 'stripe', ?, NOW(), 0, 1)
       ON DUPLICATE KEY UPDATE stripeAccountId = VALUES(stripeAccountId), stripeConnectedAt = NOW(), isActive = 1`,
        { replacements: [userId, stripeAccountId] }
    );
};

exports.disconnectStripeAccount = async (req, userId) => {
    const sequelize = getSequelizeFromReq(req);
    await sequelize.query('UPDATE PaymentMethods SET isActive = 0 WHERE userId = ? AND type = ?', { replacements: [userId, 'stripe'] });
};
