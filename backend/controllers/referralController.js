const { User, Referral, Transaction, Wallet, sequelize } = require('../models');
const { main: logger } = require('../utils/logger');
const { uuidv4 } = require('../utils/id');

/**
 * GET /api/referrals/stats
 * Returns the user's referral code and how many users they have successfully referred.
 */
exports.getStats = async (req, res) => {
    try {
        const userId = req.user.id;

        // Get user's referral code
        const user = await User.findByPk(userId, { attributes: ['referralCode'] });
        
        // Count how many users registered using this user's ID
        const referredCount = await User.count({ where: { referredBy: userId } });

        // Calculate total bonus earned from referrals
        // We look for 'referral_bonus' transactions associated with this user
        const totalEarned = await Transaction.sum('amount', {
            where: {
                userId,
                type: 'referral_bonus',
                status: 'completed'
            }
        }) || 0;

        res.status(200).json({
            referral_code: user.referralCode,
            total_referred: referredCount,
            total_bonus_earned: parseFloat(totalEarned)
        });
    } catch (error) {
        logger.error('[ReferralController] Get Stats Error:', error);
        res.status(500).json({ error: error.message });
    }
};

/**
 * POST /api/referrals/apply
 * Allows a user to apply a referral code after signup (if they haven't already).
 */
exports.applyCode = async (req, res) => {
    const { referral_code } = req.body;
    const userId = req.user.id;

    if (!referral_code) {
        return res.status(400).json({ error: 'Referral code is required' });
    }

    const t = await sequelize.transaction();
    try {
        const currentUser = await User.findByPk(userId, { transaction: t, lock: t.LOCK.UPDATE });
        
        if (currentUser.referredBy) {
            await t.rollback();
            return res.status(400).json({ error: "You have already applied a referral code." });
        }

        const referrer = await User.findOne({ where: { referralCode: referral_code }, transaction: t });
        if (!referrer) {
            await t.rollback();
            return res.status(400).json({ error: "Invalid referral code." });
        }

        if (referrer.id === userId) {
            await t.rollback();
            return res.status(400).json({ error: "You cannot refer yourself." });
        }

        // Link the user to the referrer
        await currentUser.update({ referredBy: referrer.id }, { transaction: t });

        // Create a pending referral record
        await Referral.create({
            id: uuidv4(),
            referrerId: referrer.id,
            referredId: userId,
            code: referral_code,
            status: 'pending',
            rewardAmount: 5.0000 // 5 SLE bonus
        }, { transaction: t });

        await t.commit();
        res.status(200).json({ message: "Referral code applied successfully. Bonus will be awarded on your first top-up." });
    } catch (error) {
        await t.rollback();
        logger.error('[ReferralController] Apply Code Error:', error);
        res.status(400).json({ error: error.message });
    }
};
