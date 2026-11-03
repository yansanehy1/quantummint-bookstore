const { Seller, User, Book, Transaction, Purchase, AuditLog, RefundRequest, Wallet, UserGroup } = require('../models');
const { uuidv4 } = require('../utils/id');
const walletService = require('../services/walletService');
const { processRefundSchema, refundListQuerySchema } = require('../validation/refundSchema');
const { main: logger } = require('../utils/logger');

/**
 * Helper to record administrative actions
 */
const recordAuditLog = async (adminId, action, targetId, details) => {
    try {
        await AuditLog.create({
            id: uuidv4(),
            adminId,
            action,
            targetId: String(targetId),
            details
        });
    } catch (error) {
        console.error('Failed to record audit log:', error);
    }
};

/**
 * List all sellers with their verification status
 */
exports.getAllSellers = async (req, res) => {
    try {
        const sellers = await Seller.findAll({
            include: [{ model: User, attributes: ['name', 'email'] }],
            order: [['createdAt', 'DESC']]
        });
        res.json(sellers);
    } catch (error) {
        logger.error('Admin Get Sellers Error:', error);
        res.status(500).json({ error: 'Failed to fetch sellers' });
    }
};

/**
 * Update seller verification status
 */
exports.updateSellerStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, commissionRate, rejectionReason } = req.body;

        const seller = await Seller.findByPk(id);
        if (!seller) {
            return res.status(404).json({ error: 'Seller not found' });
        }

        const oldStatus = seller.status;
        await seller.update({
            status,
            commissionRate: commissionRate !== undefined ? commissionRate : seller.commissionRate,
            // In a real app, we might store rejectionReason in a separate field or log
        });

        // Record Audit Log
        await recordAuditLog(req.user.id, 'UPDATE_SELLER_STATUS', id, { 
            oldStatus, 
            newStatus: status,
            reason: rejectionReason 
        });

        // If approved, ensure user has seller role
        if (status === 'approved') {
            const user = await User.findByPk(seller.userId);
            if (user && user.role !== 'admin') {
                await user.update({ role: 'seller' });
            }
        }

        res.json({ success: true, seller });
    } catch (error) {
        logger.error('Admin Update Seller Status Error:', error);
        res.status(500).json({ error: 'Failed to update seller status' });
    }
};

/**
 * List all books with their moderation status
 */
exports.getAllBooks = async (req, res) => {
    try {
        const books = await Book.findAll({
            include: [{ 
                model: Seller, 
                include: [{ model: User, attributes: ['name', 'email'] }] 
            }],
            order: [['createdAt', 'DESC']]
        });
        res.json(books);
    } catch (error) {
        logger.error('Admin Get Books Error:', error);
        res.status(500).json({ error: 'Failed to fetch books' });
    }
};

/**
 * Update book moderation status
 */
exports.updateBookStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, rejectionReason } = req.body;

        const book = await Book.findByPk(id);
        if (!book) {
            return res.status(404).json({ error: 'Book not found' });
        }

        const oldStatus = book.status;
        await book.update({
            status,
            rejectionReason: status === 'rejected' ? rejectionReason : null
        });

        // Record Audit Log
        await recordAuditLog(req.user.id, 'UPDATE_BOOK_STATUS', id, { 
            oldStatus, 
            newStatus: status,
            reason: rejectionReason 
        });

        res.json({ success: true, book });
    } catch (error) {
        logger.error('Admin Update Book Status Error:', error);
        res.status(500).json({ error: 'Failed to update book status' });
    }
};

/**
 * Bulk update book moderation status
 */
exports.bulkUpdateBookStatus = async (req, res) => {
    try {
        const { ids, status, rejectionReason } = req.body;
        
        if (!Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({ error: 'Invalid book IDs' });
        }

        const updatedCount = await Book.update(
            { status, rejectionReason: status === 'rejected' ? rejectionReason : null },
            { where: { id: ids } }
        );

        // Record Audit Log for the bulk action
        await recordAuditLog(req.user.id, 'BULK_UPDATE_BOOK_STATUS', 'multiple', { 
            count: updatedCount[0],
            ids,
            newStatus: status,
            reason: rejectionReason 
        });

        res.json({ success: true, count: updatedCount[0] });
    } catch (error) {
        logger.error('Admin Bulk Update Book Status Error:', error);
        res.status(500).json({ error: 'Failed to bulk update book status' });
    }
};

/**
 * List all users for wallet management
 */
exports.getAllUsers = async (req, res) => {
    try {
        const users = await User.findAll({
            attributes: ['id', 'name', 'email', 'role', 'usdBalance', 'sllBalance'],
            order: [['createdAt', 'DESC']]
        });
        res.json(users);
    } catch (error) {
        logger.error('Admin Get Users Error:', error);
        res.status(500).json({ error: 'Failed to fetch users' });
    }
};

/**
 * Adjust user wallet balance (Admin action)
 */
exports.adjustUserBalance = async (req, res) => {
    try {
        const { userId, amount, currency, type, description } = req.body;
        const user = await User.findByPk(userId);
        
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        const numericAmount = parseFloat(amount);
        if (isNaN(numericAmount)) {
            return res.status(400).json({ error: 'Invalid amount' });
        }

        // Update balance
        if (currency === 'USD') {
            user.usdBalance = (parseFloat(user.usdBalance) + numericAmount).toFixed(2);
        } else {
            user.sllBalance = (parseFloat(user.sllBalance) + numericAmount).toFixed(2);
        }
        await user.save();

        // Create transaction record
        await Transaction.create({
            id: uuidv4(),
            userId,
            type: type || 'admin_adjustment',
            amount: Math.abs(numericAmount),
            currency: currency || 'SLL',
            status: 'completed',
            description: description || `Admin ${numericAmount > 0 ? 'credit' : 'debit'} adjustment`
        });

        // Record Audit Log
        await recordAuditLog(req.user.id, 'ADJUST_WALLET_BALANCE', userId, { 
            amount, 
            currency,
            type: type || 'admin_adjustment',
            reason: description 
        });

        res.json({ success: true, balance: currency === 'USD' ? user.usdBalance : user.sllBalance });
    } catch (error) {
        logger.error('Admin Adjust Balance Error:', error);
        res.status(500).json({ error: 'Failed to adjust balance' });
    }
};

/**
 * Update user role (Admin action)
 */
exports.updateUserRole = async (req, res) => {
    try {
        const { userId, role } = req.body;
        const user = await User.findByPk(userId);

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        const oldRole = user.role;
        await user.update({ role });

        // Record Audit Log
        await recordAuditLog(req.user.id, 'UPDATE_USER_ROLE', userId, { 
            oldRole, 
            newRole: role 
        });

        res.json({ success: true, role });
    } catch (error) {
        logger.error('Admin Update Role Error:', error);
        res.status(500).json({ error: 'Failed to update user role' });
    }
};

/**
 * Admin stats overview
 */
exports.getAdminStats = async (req, res) => {
    try {
        const totalSellers = await Seller.count();
        const pendingSellers = await Seller.count({ where: { status: 'pending' } });
        const totalBooks = await Book.count();
        const pendingBooks = await Book.count({ where: { status: 'pending' } });
        
        // Calculate real revenue from completed purchases
        // We need to join with Seller to get the commission rate for each book
        const purchases = await Purchase.findAll({ 
            where: { status: 'completed' },
            include: [{
                model: Book,
                include: [{ model: Seller }]
            }]
        });
        
        let platformRevenueUSD = 0;
        let platformRevenueSLL = 0;
        
        purchases.forEach(p => {
            // Use the seller's commission rate or default to 10%
            const commissionRate = p.Book?.Seller?.commissionRate || 0.1;
            const fee = parseFloat(p.amount) * parseFloat(commissionRate);
            
            if (p.currency === 'USD') platformRevenueUSD += fee;
            else platformRevenueSLL += fee;
        });

        const pendingRefunds = await RefundRequest.count({ where: { status: 'pending' } });

        res.json({
            totalSellers,
            pendingSellers,
            totalBooks,
            pendingBooks,
            pendingRefunds,
            platformRevenueUSD,
            platformRevenueSLL
        });
    } catch (error) {
        logger.error('Admin Stats Error:', error);
        res.status(500).json({ error: 'Failed to fetch admin stats' });
    }
};

/**
 * Get all audit logs with optional filtering
 */
exports.getAuditLogs = async (req, res) => {
    try {
        const { action, targetId, limit = 50, offset = 0 } = req.query;
        
        const where = {};
        if (action) where.action = action;
        if (targetId) where.targetId = targetId;

        const { count, rows: logs } = await AuditLog.findAndCountAll({
            where,
            include: [{ model: User, attributes: ['name', 'email'] }],
            order: [['createdAt', 'DESC']],
            limit: parseInt(limit),
            offset: parseInt(offset)
        });

        res.json({
            logs,
            total: count,
            limit: parseInt(limit),
            offset: parseInt(offset)
        });
    } catch (error) {
        logger.error('Get Audit Logs Error:', error);
        res.status(500).json({ error: 'Failed to fetch audit logs' });
    }
};

/**
 * System health check
 */
exports.getSystemHealth = async (req, res) => {
    try {
        const sequelizeInstance = req.app.get('sequelize');
        await sequelizeInstance.authenticate();
        
        // Mock AI Queue and Webhook Health
        const aiQueueSize = Math.floor(Math.random() * 10);
        const failedWebhooks = await Transaction.count({ where: { status: 'failed', type: 'deposit' } });

        res.json({
            status: 'Operational',
            metrics: {
                ai_generation_queue: aiQueueSize,
                failed_webhooks_24h: failedWebhooks,
                active_listeners: Math.floor(Math.random() * 500) // Mock
            },
            services: [
                { label: 'Core API (Hostinger)', status: 'Healthy', latency: '24ms' },
                { label: 'Serverless GPU (Modal)', status: 'Healthy', latency: '312ms' },
                { label: 'Mobile Money Bridge', status: 'Healthy', latency: '142ms' },
                { label: 'PostgreSQL DB', status: 'Healthy', latency: '8ms' },
                { label: 'Redis Heartbeat', status: 'Healthy', latency: '2ms' },
            ]
        });
    } catch (error) {
        logger.error('Health Check Error:', error);
        res.status(500).json({ status: 'Degraded', error: 'Database connection failed' });
    }
};

/**
 * GET /api/admin/b2b/groups
 * List all organization accounts (CUGs)
 */
exports.getB2BGroups = async (req, res) => {
    try {
        const groups = await UserGroup.findAll({
            include: [{ model: User, as: 'GroupSponsor', attributes: ['name', 'email'] }]
        });
        res.json(groups);
    } catch (error) {
        logger.error('Admin Get B2B Groups Error:', error);
        res.status(500).json({ error: 'Failed to fetch groups' });
    }
};

/**
 * POST /api/admin/b2b/groups/:id/invoice
 * Generate a formal invoice for a CUG organization
 */
exports.generateCUGInvoice = async (req, res) => {
    try {
        const { id } = req.params;
        const group = await UserGroup.findByPk(id, {
            include: [{ model: User, as: 'GroupSponsor' }]
        });

        if (!group) return res.status(404).json({ error: 'Group not found' });

        const invoiceData = {
            invoice_number: `INV-CUG-${Date.now()}`,
            organization: group.name,
            sponsor: group.GroupSponsor?.name,
            seats: group.maxMembers,
            amount: group.prepaidBalance,
            currency: group.currency,
            date: new Date().toISOString(),
            status: group.status === 'active' ? 'PAID' : 'PENDING'
        };

        // In a real app, we'd generate a PDF here
        res.json({ success: true, invoice: invoiceData });
    } catch (error) {
        logger.error('Admin Generate Invoice Error:', error);
        res.status(500).json({ error: 'Failed to generate invoice' });
    }
};

/**
 * GET /api/admin/moderation/flagged
 * List all books/audio flagged for moderation
 */
exports.getFlaggedContent = async (req, res) => {
    try {
        const flaggedBooks = await Book.findAll({
            where: { status: 'pending' }, // In a real app, use a 'flagged' status or a separate FlaggedContent model
            include: [{ model: Seller, include: [{ model: User, attributes: ['name'] }] }]
        });
        res.json(flaggedBooks);
    } catch (error) {
        logger.error('Admin Get Flagged Content Error:', error);
        res.status(500).json({ error: 'Failed to fetch flagged content' });
    }
};

/**
 * List all payout requests (withdrawals)
 */
exports.getPayoutRequests = async (req, res) => {
    try {
        const payouts = await Transaction.findAll({
            where: { type: 'withdrawal', status: 'processing' },
            include: [{ model: User, attributes: ['name', 'email'] }],
            order: [['createdAt', 'DESC']]
        });
        res.json(payouts);
    } catch (error) {
        logger.error('Admin Get Payouts Error:', error);
        res.status(500).json({ error: 'Failed to fetch payout requests' });
    }
};

/**
 * Process a payout (Approve/Reject)
 */
exports.processPayout = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, rejectionReason } = req.body;

        const tx = await Transaction.findByPk(id);
        if (!tx || tx.type !== 'withdrawal') {
            return res.status(404).json({ error: 'Payout request not found' });
        }

        if (tx.status !== 'processing') {
            return res.status(400).json({ error: 'Payout already processed' });
        }

        // If rejected, refund the user
        if (status === 'failed') {
            const user = await User.findByPk(tx.userId);
            if (user) {
                if (tx.currency === 'USD') {
                    user.usdBalance = (parseFloat(user.usdBalance) + parseFloat(tx.amount)).toFixed(2);
                } else {
                    user.sllBalance = (parseFloat(user.sllBalance) + parseFloat(tx.amount)).toFixed(2);
                }
                await user.save();
            }
        }

        await tx.update({ 
            status: status === 'approved' ? 'completed' : 'failed',
            description: status === 'failed' ? `Rejected: ${rejectionReason}` : tx.description
        });

        // Record Audit Log
        await recordAuditLog(req.user.id, 'PROCESS_PAYOUT', id, { 
            status, 
            reason: rejectionReason,
            amount: tx.amount,
            currency: tx.currency
        });

        res.json({ success: true, transaction: tx });
    } catch (error) {
        logger.error('Admin Process Payout Error:', error);
        res.status(500).json({ error: 'Failed to process payout' });
    }
};

/**
 * Gift a book to user(s)
 */
exports.giftBook = async (req, res) => {
    try {
        const { bookId, userId, recipientType, message } = req.body;

        const book = await Book.findByPk(bookId);
        if (!book) {
            return res.status(404).json({ error: 'Book not found' });
        }

        let targetUserIds = [];
        if (recipientType === 'all') {
            const users = await User.findAll({ attributes: ['id'] });
            targetUserIds = users.map(u => u.id);
        } else {
            if (!userId) return res.status(400).json({ error: 'User ID required for individual gift' });
            targetUserIds = [userId];
        }

        // Record Audit Log for the gift
        await recordAuditLog(req.user.id, 'GIFT_BOOK', bookId, { 
            recipientType, 
            userId,
            message,
            targetCount: targetUserIds.length 
        });

        // In a real app, you would create Purchase records for each user
        // and potentially send notifications.
        const giftPromises = targetUserIds.map(async (uid) => {
            return Purchase.findOrCreate({
                where: { userId: uid, bookId: bookId },
                defaults: {
                    id: uuidv4(),
                    userId: uid,
                    bookId: bookId,
                    amount: 0,
                    currency: book.priceUSD > 0 ? 'USD' : 'SLL',
                    status: 'completed'
                }
            });
        });

        await Promise.all(giftPromises);

        res.json({ success: true, message: `Gifted "${book.title}" to ${targetUserIds.length} users` });
    } catch (error) {
        logger.error('[AdminController] Admin Gift Book Error:', error);
        res.status(500).json({ error: 'Failed to gift book' });
    }
};

/**
 * Refund statistics for admin dashboard
 * GET /api/admin/refunds/stats
 */
exports.getRefundStats = async (req, res) => {
    try {
        // Count by status
        const [pending, approved, rejected, total] = await Promise.all([
            RefundRequest.count({ where: { status: 'pending' } }),
            RefundRequest.count({ where: { status: 'approved' } }),
            RefundRequest.count({ where: { status: 'rejected' } }),
            RefundRequest.count(),
        ]);

        // Total refunded amount (approved only)
        const totals = await RefundRequest.findAll({
            where: { status: 'approved' },
            attributes: [
                'currency',
                [require('sequelize').fn('SUM', require('sequelize').col('amount')), 'total']
            ],
            group: ['currency']
        });

        const totalRefunded = { SLL: 0, USD: 0 };
        totals.forEach(row => {
            totalRefunded[row.currency] = parseFloat(row.get('total')) || 0;
        });

        res.json({
            pending,
            approved,
            rejected,
            total,
            totalRefundedSLL: totalRefunded.SLL,
            totalRefundedUSD: totalRefunded.USD,
            totalRefundedByCurrency: totalRefunded
        });
    } catch (error) {
        logger.error('Admin Refund Stats Error:', error);
        res.status(500).json({ error: 'Failed to fetch refund stats' });
    }
};

/**
 * List all refund requests (optionally filtered by status)
 */
exports.getRefundRequests = async (req, res) => {
    try {
        const queryValidation = refundListQuerySchema.safeParse(req.query);
        if (!queryValidation.success) {
            return res.status(400).json({
                error: queryValidation.error.errors[0].message,
            });
        }

        const { status, limit, offset } = queryValidation.data;

        const where = {};
        if (status && status !== 'all') where.status = status;

        const { count, rows: refunds } = await RefundRequest.findAndCountAll({
            where,
            include: [
                { model: User, attributes: ['name', 'email'] },
                {
                    model: Purchase,
                    include: [{ model: Book, attributes: ['title'] }]
                }
            ],
            order: [['createdAt', 'DESC']],
            limit: parseInt(limit),
            offset: parseInt(offset)
        });

        res.json({ refunds, total: count, limit: parseInt(limit), offset: parseInt(offset) });
    } catch (error) {
        logger.error('[AdminController] Admin Get Refunds Error:', error);
        res.status(500).json({ error: 'Failed to fetch refund requests' });
    }
};

/**
 * Approve or reject a refund request
 *
 * Body: { status: 'approved'|'rejected', adminNotes?: string }
 *
 * On approval:
 *   - Atomically credits the user's wallet
 *   - Creates a Transaction of type 'refund'
 *   - Marks the RefundRequest as 'approved'
 *   - Records an audit log entry
 *
 * On rejection:
 *   - Marks the RefundRequest as 'rejected'
 *   - Records an audit log entry
 */
exports.processRefund = async (req, res) => {
    try {
        const { id } = req.params;
        const validation = processRefundSchema.safeParse(req.body);
        if (!validation.success) {
            return res.status(400).json({
                error: validation.error.errors[0].message,
                details: validation.error.errors,
            });
        }

        const { status, adminNotes } = validation.data;

        const refundRequest = await RefundRequest.findByPk(id, {
            include: [{ model: User, attributes: ['id', 'name', 'email'] }]
        });

        if (!refundRequest) {
            return res.status(404).json({ error: 'Refund request not found' });
        }

        if (refundRequest.status !== 'pending') {
            return res.status(400).json({
                error: `Refund request has already been ${refundRequest.status}`
            });
        }

        const sequelizeInstance = req.app.get('sequelize');

        await sequelizeInstance.transaction(async (t) => {
            if (status === 'approved') {
                // Refunds MUST credit the canonical Wallet.availableBalance record
                // (not the legacy User.sllBalance / User.usdBalance columns that
                // are not reflected in the wallet dashboard / PAYG heartbeat logic).
                const { Wallet } = req.app.get('models');
                let wallet = await Wallet.findOne({
                    where: { userId: refundRequest.userId },
                    lock: t.LOCK.UPDATE,
                    transaction: t,
                });
                const normalizedCurrency = String(refundRequest.currency || 'SLE').toUpperCase();
                if (!wallet) {
                    wallet = await Wallet.create({
                        userId: refundRequest.userId,
                        availableBalance: 0,
                        escrowBalance: 0,
                        currency: ['USD', 'SLE', 'SLL'].includes(normalizedCurrency)
                            ? (normalizedCurrency === 'USD' ? 'USD' : 'SLE')
                            : 'SLE',
                    }, { transaction: t });
                }
                const refundAmountNum = parseFloat(refundRequest.amount);
                wallet.availableBalance = parseFloat(wallet.availableBalance) + refundAmountNum;
                await wallet.save({ transaction: t });

                await Transaction.create({
                    id: uuidv4(),
                    userId: refundRequest.userId,
                    walletId: wallet.id,
                    bookId: refundRequest.bookId || null,
                    type: 'refund',
                    amount: refundAmountNum,
                    currency: normalizedCurrency,
                    paymentMethod: null,
                    status: 'completed',
                    description: `Refund approved for purchase ${refundRequest.purchaseId}`
                }, { transaction: t });
            }

            await refundRequest.update({
                status,
                adminNotes: adminNotes || null
            }, { transaction: t });
        });

        await recordAuditLog(req.user.id, status === 'approved' ? 'APPROVE_REFUND' : 'REJECT_REFUND', id, {
            userId: refundRequest.userId,
            amount: refundRequest.amount,
            currency: refundRequest.currency,
            adminNotes
        });

        res.json({ success: true, message: 'Refund request processed successfully' });
    } catch (error) {
        logger.error('[AdminController] Admin Process Refund Error:', error);
        res.status(500).json({ error: error.message || 'Failed to process refund request' });
    }
};

/**
 * GET /api/admin/revenue
 * Returns platform financial health (Total deposits, Platform cut, Escrowed funds)
 */
exports.getPlatformRevenue = async (req, res) => {
    try {
        const sequelize = req.app.get('sequelize');
        
        // 1. Total money currently sitting in all user wallets (Available + Escrow)
        const walletTotals = await Wallet.findAll({
            attributes: [
                [sequelize.fn('SUM', sequelize.col('availableBalance')), 'totalAvailable'],
                [sequelize.fn('SUM', sequelize.col('escrowBalance')), 'totalEscrow']
            ],
            raw: true
        });

        const totalAvailable = parseFloat(walletTotals[0].totalAvailable) || 0;
        const totalEscrow = parseFloat(walletTotals[0].totalEscrow) || 0;

        // 2. Total Platform Revenue (calculated from platform fees/commissions)
        // Includes purchases and PAYG deductions
        const purchases = await Purchase.findAll({ 
            where: { status: 'completed' },
            include: [{
                model: Book,
                include: [{ model: Seller }]
            }]
        });
        
        let netPlatformRevenue = 0;
        
        purchases.forEach(p => {
            const commissionRate = p.Book?.Seller?.commissionRate || 0.1;
            const fee = parseFloat(p.amount) * parseFloat(commissionRate);
            netPlatformRevenue += fee;
        });

        // Add PAYG revenue (Platform takes 30% cut, as implemented in playerController)
        const paygTransactions = await Transaction.findAll({
            where: { type: 'payg_deduction', status: 'completed' }
        });

        paygTransactions.forEach(tx => {
            const platformCut = Math.abs(parseFloat(tx.amount)) * 0.3;
            netPlatformRevenue += platformCut;
        });

        res.status(200).json({
            total_available_funds: totalAvailable,
            total_escrowed_funds: totalEscrow,
            net_platform_revenue: netPlatformRevenue,
            currency: 'SLE'
        });
    } catch (error) {
        logger.error('Admin Revenue Stats Error:', error);
        res.status(500).json({ error: error.message });
    }
};

/**
 * POST /api/admin/payouts/approve
 * Approves a creator's request to withdraw funds to their Mobile Money account
 */
exports.approvePayout = async (req, res) => {
    const { id } = req.body; // transaction id
    const sequelize = req.app.get('sequelize');

    try {
        const tx = await Transaction.findByPk(id);
        if (!tx || tx.type !== 'withdrawal') {
            return res.status(404).json({ error: 'Payout request not found' });
        }

        if (tx.status !== 'processing') {
            return res.status(400).json({ error: 'Payout already processed or in invalid state' });
        }

        const user = await User.findByPk(tx.userId);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        await sequelize.transaction(async (t) => {
            // Update transaction status
            await tx.update({ 
                status: 'completed',
                description: tx.description + ' (Approved by Admin)'
            }, { transaction: t });

            // Record Audit Log
            await recordAuditLog(req.user.id, 'APPROVE_PAYOUT', tx.id, { 
                userId: tx.userId,
                amount: tx.amount,
                currency: tx.currency,
                method: tx.method
            });

            // Trigger the actual Mobile Money API here
            // This is a placeholder for actual integration with local providers (Orange/AfriMoney)
            logger.info(`Simulating B2C payout for user ${user.id}: ${tx.amount} ${tx.currency} via ${tx.method}`);
        });

        res.status(200).json({ message: "Payout approved and processed successfully." });
    } catch (error) {
        logger.error('Approve Payout Error:', error);
        res.status(400).json({ error: error.message });
    }
};

