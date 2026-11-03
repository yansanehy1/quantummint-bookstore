const express = require('express');
const router = express.Router();
const creatorAnalyticsController = require('../controllers/creatorAnalyticsController');
const { authenticateToken } = require('../middleware/authMiddleware');

// All analytics routes require authentication
router.use(authenticateToken);

/**
 * @route   GET /api/creator/dashboard/summary
 * @desc    Get high-level lifetime stats for the creator
 */
router.get('/summary', creatorAnalyticsController.getSummary);

/**
 * @route   GET /api/creator/dashboard/chart
 * @desc    Get daily listening and earning data for the last 30 days
 */
router.get('/chart', creatorAnalyticsController.getChartData);

/**
 * @route   GET /api/creator/dashboard/top-books
 * @desc    Get top books ranked by revenue
 */
router.get('/top-books', creatorAnalyticsController.getTopBooks);

module.exports = router;
