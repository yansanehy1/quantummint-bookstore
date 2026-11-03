const { Wallet, Transaction, Book, User, Seller, sequelize } = require('../models');
const { main: logger } = require('../utils/logger');
const awardController = require('./awardController');

/**
 * Online PAYG Metering Heartbeat
 * Deducts wallet, credits creator.
 */
exports.heartbeat = async (req, res) => {
    const { book_id, seconds_listened } = req.body;
    const userId = req.user.id;

    if (!book_id || !seconds_listened) {
        return res.status(400).json({ error: 'Missing book_id or seconds_listened' });
    }

    const user = await User.findByPk(userId);
    
    // 1. Check for CUG/Organization Bypass
    if (user.cugId) {
        // User is part of a CUG, verify if group is active
        const { UserGroup } = require('../models');
        const group = await UserGroup.findByPk(user.cugId);
        
        if (group && group.status === 'active') {
            // If allowedBookIds is null, access is platform-wide
            if (!group.allowedBookIds || group.allowedBookIds.includes(book_id)) {
                logger.info(`[Heartbeat] Bypass deduction for CUG user ${userId} on book ${book_id}`);
                return res.status(200).json({
                    action: 'continue',
                    remaining_balance: null, // Unlimited for CUG
                    is_cug: true
                });
            }
        }
    }

    const t = await sequelize.transaction();
    try {
        const book = await Book.findByPk(book_id, { include: [{ model: Seller }] });
        if (!book) {
            await t.rollback();
            return res.status(404).json({ error: 'Book not found' });
        }

        const wallet = await Wallet.findOne({ where: { userId }, lock: t.LOCK.UPDATE, transaction: t });
        if (!wallet) {
            await t.rollback();
            return res.status(404).json({ error: 'Wallet not found' });
        }

        const costPerSecond = book.pricePerMinute / 60;
        const totalCost = costPerSecond * seconds_listened;

        if (wallet.availableBalance < totalCost) {
            await t.rollback();
            return res.status(402).json({ 
                action: 'pause_insufficient_funds',
                remaining_balance: wallet.availableBalance 
            });
        }

        // 1. Deduct from Learner
        wallet.availableBalance = parseFloat(wallet.availableBalance) - totalCost;
        await wallet.save({ transaction: t });

        await Transaction.create({
            userId,
            walletId: wallet.id,
            amount: -totalCost,
            type: 'payg_deduction',
            currency: wallet.currency,
            description: `PAYG Heartbeat for ${book.title}`,
            status: 'completed'
        }, { transaction: t });

        // 2. Credit Creator (70% revenue share)
        if (book.Seller && book.Seller.userId) {
            const creatorWallet = await Wallet.findOne({ 
                where: { userId: book.Seller.userId }, 
                lock: t.LOCK.UPDATE, 
                transaction: t 
            });
            
            if (creatorWallet) {
                const creatorEarning = totalCost * 0.7;
                creatorWallet.availableBalance = parseFloat(creatorWallet.availableBalance) + creatorEarning;
                await creatorWallet.save({ transaction: t });

                await Transaction.create({
                    userId: book.Seller.userId,
                    walletId: creatorWallet.id,
                    amount: creatorEarning,
                    type: 'creator_earning',
                    currency: creatorWallet.currency,
                    description: `Earning from PAYG: ${book.title}`,
                    status: 'completed'
                }, { transaction: t });
            }
        }

        await t.commit();

        // Check for new awards asynchronously (don't block heartbeat response)
        awardController.checkAndUnlockAwards(userId).catch(err => 
            logger.error(`[Heartbeat] Award sync error for user ${userId}:`, err)
        );

        res.status(200).json({
            action: 'continue',
            remaining_balance: wallet.availableBalance
        });
    } catch (error) {
        await t.rollback();
        logger.error('Heartbeat error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Lock funds for Offline Download
 */
exports.lockEscrow = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { book_id, requested_minutes } = req.body;
        const userId = req.user.id;

        const book = await Book.findByPk(book_id);
        if (!book) {
            await t.rollback();
            return res.status(404).json({ error: 'Book not found' });
        }

        const wallet = await Wallet.findOne({ where: { userId }, lock: t.LOCK.UPDATE, transaction: t });
        const totalCost = book.pricePerMinute * requested_minutes;

        if (wallet.availableBalance < totalCost) {
            await t.rollback();
            return res.status(402).json({ error: 'Insufficient balance' });
        }

        wallet.availableBalance = parseFloat(wallet.availableBalance) - totalCost;
        wallet.escrowBalance = parseFloat(wallet.escrowBalance) + totalCost;
        await wallet.save({ transaction: t });

        await Transaction.create({
            userId,
            walletId: wallet.id,
            bookId: book.id,
            amount: -totalCost,
            type: 'escrow_lock',
            currency: wallet.currency,
            description: `Escrow lock for offline listening: ${book.title}`,
            status: 'completed'
        }, { transaction: t });

        await t.commit();

        res.status(200).json({
            message: 'Funds moved to escrow',
            escrow_balance: wallet.escrowBalance,
            available_balance: wallet.availableBalance
        });

    } catch (error) {
        await t.rollback();
        logger.error('Escrow lock error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Sync offline listening time and settle escrow
 */
exports.syncEscrow = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { book_id, actual_minutes_listened } = req.body;
        const userId = req.user.id;

        const book = await Book.findByPk(book_id, { include: [{ model: Seller }] });
        const wallet = await Wallet.findOne({ where: { userId }, lock: t.LOCK.UPDATE, transaction: t });
        
        // Find the original escrow transaction by the concrete (userId, bookId, type) tuple.
        // Escrow lookups previously used LIKE on description text against the book.title
        // which breaks when titles are renamed or when a user locks escrow twice for the same title.
        const lockTxn = await Transaction.findOne({
            where: {
                userId,
                bookId: book ? book.id : book_id,
                type: 'escrow_lock',
            },
            order: [['createdAt', 'DESC']],
            transaction: t
        });

        if (!lockTxn) {
            await t.rollback();
            return res.status(404).json({ error: 'No escrow found for this book' });
        }

        const lockedAmount = Math.abs(parseFloat(lockTxn.amount));
        const actualCost = book.pricePerMinute * actual_minutes_listened;
        const refundAmount = Math.max(0, lockedAmount - actualCost);
        const earningAmount = Math.min(lockedAmount, actualCost);

        // Update learner's wallet
        wallet.escrowBalance = parseFloat(wallet.escrowBalance) - lockedAmount;
        wallet.availableBalance = parseFloat(wallet.availableBalance) + refundAmount;
        await wallet.save({ transaction: t });

        if (refundAmount > 0) {
            await Transaction.create({
                userId,
                walletId: wallet.id,
                amount: refundAmount,
                type: 'escrow_refund',
                currency: wallet.currency,
                description: `Refund from unused offline time: ${book.title}`,
                status: 'completed'
            }, { transaction: t });
        }

        // Credit Creator (70%)
        if (book.Seller && book.Seller.userId) {
            const creatorWallet = await Wallet.findOne({ 
                where: { userId: book.Seller.userId }, 
                lock: t.LOCK.UPDATE, 
                transaction: t 
            });
            
            if (creatorWallet) {
                const creatorEarning = earningAmount * 0.7;
                creatorWallet.availableBalance = parseFloat(creatorWallet.availableBalance) + creatorEarning;
                await creatorWallet.save({ transaction: t });

                await Transaction.create({
                    userId: book.Seller.userId,
                    walletId: creatorWallet.id,
                    amount: creatorEarning,
                    type: 'creator_earning',
                    currency: creatorWallet.currency,
                    description: `Earning from offline sync: ${book.title}`,
                    status: 'completed'
                }, { transaction: t });
            }
        }

        await t.commit();

        res.status(200).json({
            message: 'Escrow settled',
            actual_cost: actual_cost,
            refunded: refundAmount,
            available_balance: wallet.availableBalance
        });

    } catch (error) {
        await t.rollback();
        logger.error('Escrow sync error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Serve HLS encryption key securely.
 * Grants access to the AES-128 decryption key ONLY if one of the following is true:
 *   1. User has a non-refunded purchase of the book.
 *   2. Has an active individual Subscription covering the book.
 *   3. Is in an ACTIVE Closed User Group whose allowedBookIds includes bookId (or null=unrestricted).
 */
exports.getHlsKey = async (req, res) => {
    try {
        const { bookId } = req.params;
        const userId = req.user.id;
        const path = require('path');
        const fs = require('fs');
        const { Purchase, Subscription, UserGroup } = require('../models');

        // 1. Fetch book ownership check: require a valid user record
        const user = await User.findByPk(userId);
        if (!user) return res.status(401).json({ error: 'Unauthorized' });

        // 2. Validate bookId early — only simple UUID-like alphanumerics + hyphens/underscores,
        // prevent path traversal / shell
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(String(bookId))) {
            return res.status(400).json({ error: 'Invalid book identifier' });
        }

        // 3. CUG bypass first — user is part of an active Closed User Group
        let authorized = false;
        if (user.cugId) {
            const group = await UserGroup.findByPk(user.cugId);
            if (group && group.status === 'active') {
                authorized = !group.allowedBookIds
                    || Array.isArray(group.allowedBookIds) && group.allowedBookIds.includes(bookId);
            }
        }

        // 4. Individual purchase check
        if (!authorized) {
            const purchase = await Purchase.findOne({
                where: { userId, bookId, status: 'completed' }
            });
            authorized = !!purchase;
        }

        // 5. Active subscription check
        if (!authorized) {
            const { Op } = require('sequelize');
            const now = new Date();
            const sub = await Subscription.findOne({
                where: {
                    userId,
                    status: 'active',
                    startDate: { [Op.lte]: now },
                    endDate:   { [Op.gte]: now },
                },
            });
            authorized = !!sub;
        }

        if (!authorized) {
            logger.warn(`[HLS Key] User ${userId} denied decryption key for book ${bookId}: no purchase/sub/cug`);
            return res.status(403).json({ error: 'You do not own this book or an active subscription.' });
        }

        // 6. Resolve key path and enforce it's inside the storage/hls base directory
        const baseDir = path.resolve(process.cwd(), 'storage', 'hls');
        const keyDir  = path.resolve(baseDir, String(bookId));
        if (!keyDir.startsWith(baseDir + path.sep)) {
            return res.status(400).json({ error: 'Invalid book identifier' });
        }
        const keyPath = path.join(keyDir, 'enc.key');
        if (!fs.existsSync(keyPath)) {
            return res.status(404).json({ error: 'Key not found' });
        }

        // 7. Serve the binary key file
        res.sendFile(keyPath);

    } catch (error) {
        logger.error('HLS Key serving error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
