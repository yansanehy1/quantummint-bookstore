const express = require('express');
const router = express.Router();
const { User } = require('../models');
const { authenticateToken, isAdmin } = require('../middleware/authMiddleware');
const asyncHandler = require('../middleware/asyncHandler');
const path = require('path');
const fs = require('fs');
const { sendPushNotification } = require('../services/notificationService');

/**
 * GET /api/admin/kyc/pending
 * List all users waiting for KYC approval.
 */
router.get('/pending', authenticateToken, isAdmin, asyncHandler(async (req, res) => {
    const pendingUsers = await User.findAll({
        attributes: ['id', 'name', 'email', 'phoneNumber', 'kycSubmittedAt', 'kycDocumentUrl'],
        where: { kycStatus: 'pending' },
        order: [['kycSubmittedAt', 'ASC']]
    });

    res.status(200).json({ pending_applications: pendingUsers });
}));

/**
 * GET /api/admin/kyc/document/:filename
 * Securely serve the KYC document to the admin (since it's not in a public folder).
 */
router.get('/document/:filename', authenticateToken, isAdmin, (req, res) => {
    const baseDir = path.resolve(process.cwd(), 'backend/storage/kyc_documents');
    const requested = path.basename(path.normalize(req.params.filename));
    if (!requested || requested.startsWith('.')) {
        return res.status(400).json({ error: "Invalid filename." });
    }
    const filePath = path.join(baseDir, requested);
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(baseDir + path.sep) && resolved !== baseDir) {
        return res.status(400).json({ error: "Invalid filename." });
    }
    if (fs.existsSync(filePath)) {
        res.sendFile(filePath);
    } else {
        res.status(404).json({ error: "Document not found." });
    }
});

/**
 * POST /api/admin/kyc/review
 * Approve or Reject a KYC application.
 */
router.post('/review', authenticateToken, isAdmin, asyncHandler(async (req, res) => {
    const { user_id, action, rejection_reason } = req.body; // action = 'approve' or 'reject'

    if (!user_id || !action) {
        return res.status(400).json({ error: "User ID and action are required." });
    }

    const newStatus = action === 'approve' ? 'approved' : 'rejected';

    const [updated] = await User.update({
        kycStatus: newStatus
    }, {
        where: { id: user_id }
    });

    if (updated === 0) {
        return res.status(404).json({ error: "User not found." });
    }

    // Trigger Push Notification to the user informing them of the decision
    const title = action === 'approve' ? 'KYC Approved! 🚀' : 'KYC Update Required';
    const body = action === 'approve' 
        ? 'Your account is now verified. You can start minting audiobooks for free!' 
        : `Your KYC was rejected. Reason: ${rejection_reason || 'Incomplete document'}. Please re-upload.`;
    
    await sendPushNotification(user_id, title, body, { type: 'kyc_update', status: newStatus });

    res.status(200).json({ message: `User KYC has been ${newStatus}.` });
}));

module.exports = router;
