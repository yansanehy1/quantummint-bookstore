const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const { PromoCode, Wallet, Transaction, sequelize } = require('../models');
const { authenticateToken } = require('../middleware/authMiddleware');
const { uuidv4 } = require('../utils/id');

/**
 * Apply a promo code to the user's wallet
 * POST /api/promo/apply
 */
router.post('/apply', authenticateToken, asyncHandler(async (req, res) => {
    const { code } = req.body;
    const userId = req.user.id;

    if (!code) {
        return res.status(400).json({ error: 'Promo code is required' });
    }

    const t = await sequelize.transaction();
    try {
        const promo = await PromoCode.findOne({ 
            where: { code: code.toUpperCase(), isActive: true },
            lock: t.LOCK.UPDATE,
            transaction: t
        });

        if (!promo) {
            await t.rollback();
            return res.status(404).json({ error: 'Invalid or inactive promo code' });
        }

        if (promo.expiryDate && new Date() > promo.expiryDate) {
            await t.rollback();
            return res.status(400).json({ error: 'Promo code has expired' });
        }

        if (promo.usedCount >= promo.maxUses) {
            await t.rollback();
            return res.status(400).json({ error: 'Promo code usage limit reached' });
        }

        // Check if user already used this promo (could add a PromoUsage table for this)
        // For now, assume fixed codes like "FIRST100" can be used once per user
        const existingUse = await Transaction.findOne({
            where: { userId, description: `Promo code: ${promo.code}` },
            transaction: t
        });

        if (existingUse) {
            await t.rollback();
            return res.status(400).json({ error: 'You have already used this promo code' });
        }

        const wallet = await Wallet.findOne({ where: { userId }, lock: t.LOCK.UPDATE, transaction: t });
        if (!wallet) throw new Error('Wallet not found');

        const bonusAmount = parseFloat(promo.value);
        wallet.availableBalance = parseFloat(wallet.availableBalance) + bonusAmount;
        await wallet.save({ transaction: t });

        await Transaction.create({
            id: uuidv4(),
            userId,
            walletId: wallet.id,
            type: 'promo_bonus',
            amount: bonusAmount,
            currency: promo.currency,
            status: 'completed',
            description: `Promo code: ${promo.code}`
        }, { transaction: t });

        promo.usedCount += 1;
        await promo.save({ transaction: t });

        await t.commit();
        res.json({ 
            success: true, 
            message: `Successfully applied promo code! ${promo.currency} ${bonusAmount} added to your wallet.`,
            new_balance: wallet.availableBalance
        });
    } catch (error) {
        await t.rollback();
        throw error;
    }
}));

module.exports = router;
