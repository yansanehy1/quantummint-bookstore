const express = require('express');
const router = express.Router();
const playerController = require('../controllers/playerController');
const { authenticateToken } = require('../middleware/authMiddleware');

router.use(authenticateToken);

/**
 * Online PAYG Heartbeat
 * POST /api/player/heartbeat
 */
router.post('/heartbeat', playerController.heartbeat);

/**
 * Offline Escrow Lock
 * POST /api/player/escrow/lock
 */
router.post('/escrow/lock', playerController.lockEscrow);

/**
 * Offline Escrow Sync
 * POST /api/player/escrow/sync
 */
router.post('/escrow/sync', playerController.syncEscrow);

/**
 * Serve HLS encryption key
 * GET /api/player/keys/:bookId/enc.key
 */
router.get('/keys/:bookId/enc.key', playerController.getHlsKey);

module.exports = router;
