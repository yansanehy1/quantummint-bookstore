const express = require('express');
const router = express.Router();
const awardController = require('../controllers/awardController');
const { authenticateToken } = require('../middleware/authMiddleware');

router.use(authenticateToken);

/**
 * POST /api/awards/sync
 * Sync user progress and unlock awards
 */
router.post('/sync', awardController.syncAwards);

/**
 * GET /api/awards/my-badges
 * List all badges for the current user
 */
router.get('/my-badges', awardController.getMyBadges);

module.exports = router;
