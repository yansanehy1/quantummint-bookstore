const { Award, UserAward, Transaction, Wallet, User, ReadingSession, sequelize } = require('../models');
const { main: logger } = require('../utils/logger');
const { uuidv4 } = require('../utils/id');

/**
 * Helper Function: Check and Unlock Awards
 * This checks total listening time (from ReadingSessions) against predefined milestones.
 */
exports.checkAndUnlockAwards = async (userId) => {
    const t = await sequelize.transaction();
    try {
        const unlockedBadges = [];

        // 1. Get user's total listening time (in seconds)
        // Using PAYG deductions as per technical spec for accuracy
        const listenStats = await Transaction.count({
            where: {
                userId,
                type: 'payg_deduction',
                status: 'completed'
            },
            transaction: t
        });
        
        // Each heartbeat is 60 seconds (1 minute)
        const totalMinutesListened = listenStats; 

        // 2. Define milestone logic
        const milestones = [ 
            { code: 'bronze_ear', required_minutes: 600, title: 'Bronze Ear (10 Hours)' }, 
            { code: 'silver_ear', required_minutes: 3000, title: 'Silver Ear (50 Hours)' } 
        ]; 

        // 3. Check each milestone 
        for (const milestone of milestones) { 
            if (totalMinutesListened >= milestone.required_minutes) { 
                
                // Find or Create the award in the DB
                const [award] = await Award.findOrCreate({
                    where: { title: milestone.title },
                    defaults: {
                        id: uuidv4(),
                        title: milestone.title,
                        roleTarget: 'learner',
                        description: `Listen for ${milestone.required_minutes / 60} hours`,
                        rewardAmount: milestone.code === 'silver_ear' ? 10.0000 : 0.0000 // Bonus for Silver
                    },
                    transaction: t
                });

                // Check if user already has this award 
                const alreadyUnlocked = await UserAward.findOne({ 
                    where: { userId, awardId: award.id },
                    transaction: t
                }); 

                if (!alreadyUnlocked) { 
                    // Unlock the award 
                    await UserAward.create({ 
                        id: uuidv4(),
                        userId, 
                        awardId: award.id,
                        unlockedAt: new Date()
                    }, { transaction: t }); 

                    // If the award has a monetary reward, credit the wallet 
                    if (parseFloat(award.rewardAmount) > 0) { 
                        const wallet = await Wallet.findOne({ 
                            where: { userId }, 
                            lock: t.LOCK.UPDATE, 
                            transaction: t 
                        }); 
                        
                        if (wallet) {
                            wallet.availableBalance = parseFloat(wallet.availableBalance) + parseFloat(award.rewardAmount);
                            await wallet.save({ transaction: t }); 

                            await Transaction.create({ 
                                id: uuidv4(),
                                userId,
                                walletId: wallet.id, 
                                amount: award.rewardAmount, 
                                type: 'deposit',
                                currency: wallet.currency,
                                status: 'completed',
                                description: `Award Bonus: ${award.title}` 
                            }, { transaction: t }); 
                        }
                    } 
                    unlockedBadges.push(award.title); 
                    logger.info(`[Awards] User ${userId} unlocked award: ${award.title}`);
                } 
            } 
        } 
        
        await t.commit();
        return unlockedBadges; 

    } catch (error) {
        await t.rollback();
        logger.error('[AwardController] checkAndUnlockAwards Error:', error);
        throw error;
    }
};

/**
 * POST /api/awards/sync
 * Triggers the check to see if new awards should be unlocked.
 */
exports.syncAwards = async (req, res) => {
    try {
        const newlyUnlocked = await exports.checkAndUnlockAwards(req.user.id);
        res.status(200).json({
            success: true,
            message: "Sync complete",
            new_awards: newlyUnlocked
        });
    } catch (error) {
        logger.error('[AwardController] Sync Awards Error:', error);
        res.status(500).json({ error: error.message });
    }
};

/**
 * GET /api/awards/my-badges
 * Fetches all awards for the user's profile screen (both locked and unlocked).
 */
exports.getMyBadges = async (req, res) => {
    try {
        const userId = req.user.id;
        const userRole = req.user.role === 'seller' ? 'seller' : 'learner';

        // Get all awards applicable to this user's role 
        const allAwards = await Award.findAll({ where: { roleTarget: userRole } }); 
        
        // Get the ones the user has unlocked 
        const unlocked = await UserAward.findAll({ where: { userId } }); 
        const unlockedIds = unlocked.map(u => u.awardId); 

        // Format the response for the frontend 
        const badges = allAwards.map(award => ({ 
            id: award.id, 
            title: award.title, 
            description: award.description, 
            reward_amount: parseFloat(award.rewardAmount), 
            is_unlocked: unlockedIds.includes(award.id),
            unlocked_at: unlocked.find(u => u.awardId === award.id)?.unlockedAt || null
        })); 

        res.status(200).json({ badges }); 
    } catch (error) {
        logger.error('[AwardController] Get My Badges Error:', error);
        res.status(500).json({ error: error.message });
    }
};
