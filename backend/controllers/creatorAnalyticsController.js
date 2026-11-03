const { Wallet, Transaction, Book, Seller, User, ReadingSession, sequelize } = require('../models');
const { Op } = require('sequelize');
const { main: logger } = require('../utils/logger');

/**
 * GET /api/creator/dashboard/summary
 * Returns the high-level lifetime stats for the creator.
 */
exports.getSummary = async (req, res) => {
    try {
        const userId = req.user.id;
        
        // Ensure user is a creator
        const seller = await Seller.findOne({ where: { userId } });
        if (!seller) {
            return res.status(403).json({ error: "Access denied. Creator account required." });
        }

        // 1. Get Wallet Balance
        const wallet = await Wallet.findOne({ where: { userId } });
        if (!wallet) {
            return res.status(404).json({ error: "Wallet not found" });
        }

        // 2. Get Total Lifetime Earnings
        const earnings = await Transaction.sum('amount', {
            where: {
                walletId: wallet.id,
                type: 'creator_earning',
                status: 'completed'
            }
        }) || 0;

        // 3. Get Total Books Published
        const booksCount = await Book.count({
            where: {
                sellerId: seller.id,
                status: 'published'
            }
        });

        // 4. Get Total Minutes Listened
        // Each 'payg_deduction' transaction represents 1 minute (60 seconds) of listening
        const listens = await Transaction.count({
            include: [{
                model: Book,
                where: { sellerId: seller.id }
            }],
            where: {
                type: 'payg_deduction',
                status: 'completed'
            }
        });

        res.status(200).json({
            available_balance: parseFloat(wallet.availableBalance),
            lifetime_earnings: parseFloat(earnings),
            total_published_books: booksCount,
            total_minutes_listened: listens
        });
    } catch (error) {
        logger.error('[CreatorAnalyticsController] getSummary Error:', error);
        res.status(500).json({ error: error.message });
    }
};

/**
 * GET /api/creator/dashboard/chart
 * Returns daily listening and earning data for the last 30 days.
 */
exports.getChartData = async (req, res) => {
    try {
        const userId = req.user.id;
        
        const seller = await Seller.findOne({ where: { userId } });
        if (!seller) {
            return res.status(403).json({ error: "Access denied. Creator account required." });
        }

        const wallet = await Wallet.findOne({ where: { userId } });
        
        // Aggregate earnings grouped by day for the last 30 days
        // Using raw query for DATE_TRUNC as it's cleaner in Postgres
        const dailyStats = await Transaction.findAll({
            attributes: [
                [sequelize.fn('DATE_TRUNC', 'day', sequelize.col('createdAt')), 'date'],
                [sequelize.fn('SUM', sequelize.col('amount')), 'daily_earnings'],
                [sequelize.fn('COUNT', sequelize.col('id')), 'daily_minutes']
            ],
            where: {
                walletId: wallet.id,
                type: 'creator_earning',
                status: 'completed',
                createdAt: {
                    [Op.gte]: sequelize.literal("NOW() - INTERVAL '30 days'")
                }
            },
            group: [sequelize.fn('DATE_TRUNC', 'day', sequelize.col('createdAt'))],
            order: [[sequelize.fn('DATE_TRUNC', 'day', sequelize.col('createdAt')), 'ASC']]
        });

        res.status(200).json({ chart_data: dailyStats });
    } catch (error) {
        logger.error('[CreatorAnalyticsController] getChartData Error:', error);
        res.status(500).json({ error: error.message });
    }
};

/**
 * GET /api/creator/dashboard/top-books
 * Returns the creator's books ranked by total revenue generated.
 */
exports.getTopBooks = async (req, res) => {
    try {
        const userId = req.user.id;
        
        const seller = await Seller.findOne({ where: { userId } });
        if (!seller) {
            return res.status(403).json({ error: "Access denied. Creator account required." });
        }

        // Find top books by revenue
        const topBooks = await Book.findAll({
            where: { sellerId: seller.id },
            attributes: [
                'id', 'title', 'coverUrl',
                [sequelize.fn('SUM', sequelize.col('Transactions.amount')), 'total_revenue'],
                [sequelize.fn('COUNT', sequelize.col('Transactions.id')), 'total_minutes']
            ],
            include: [{
                model: Transaction,
                attributes: [],
                where: {
                    type: 'creator_earning',
                    status: 'completed'
                },
                required: false
            }],
            group: ['Book.id'],
            order: [[sequelize.literal('total_revenue'), 'DESC']],
            limit: 5
        });

        res.status(200).json({ top_books: topBooks });
    } catch (error) {
        logger.error('[CreatorAnalyticsController] getTopBooks Error:', error);
        res.status(500).json({ error: error.message });
    }
};
