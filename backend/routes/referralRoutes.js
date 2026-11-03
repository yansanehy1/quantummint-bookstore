const express = require('express');
const router = express.Router();
const referralController = require('../controllers/referralController');
const { authenticateToken } = require('../middleware/authMiddleware');

router.use(authenticateToken);

/**
 * GET /api/referrals/stats
 * Returns the user's referral code and statistics
 */
router.get('/stats', referralController.getStats);

/**
 * POST /api/referrals/apply
 * Allows applying a referral code after signup
 */
router.post('/apply', referralController.applyCode);

module.exports = router;
