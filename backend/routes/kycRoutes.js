const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { User } = require('../models');
const { authenticateToken } = require('../middleware/authMiddleware');
const asyncHandler = require('../middleware/asyncHandler');

// Configure Multer to save files in a private directory (NOT accessible via public URL)
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, path.join(process.cwd(), 'backend/storage/kyc_documents/'));
    },
    filename: function (req, file, cb) {
        // Create a unique filename: user_id + timestamp + extension
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, req.user.id + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

// Only allow images and PDFs
const fileFilter = (req, file, cb) => {
    if (file.mimetype === 'image/jpeg' || file.mimetype === 'image/png' || file.mimetype === 'application/pdf') {
        cb(null, true);
    } else {
        cb(new Error('Invalid file type. Only JPG, PNG, and PDF are allowed.'), false);
    }
};

const upload = multer({ 
    storage: storage, 
    fileFilter: fileFilter, 
    limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit 
});

/**
 * POST /api/kyc/upload
 * Creators upload their ID to apply for free AI Minting access.
 */
router.post('/upload', authenticateToken, upload.single('id_document'), asyncHandler(async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: "Please upload a valid ID document." });
    }

    const documentPath = req.file.filename;

    // Update the user's KYC status to 'pending'
    await User.update({
        kycStatus: 'pending',
        kycDocumentUrl: documentPath,
        kycSubmittedAt: new Date()
    }, {
        where: { id: req.user.id }
    });

    res.status(200).json({ 
        message: "KYC document submitted successfully. Please wait for admin approval." 
    });
}));

module.exports = router;
