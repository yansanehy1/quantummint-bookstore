const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const asyncHandler = require('../middleware/asyncHandler');
const { registerSchema, loginSchema, phoneSchema, otpVerifySchema } = require('../validation/authSchema');
const { main: logger } = require('../utils/logger');
const emailService = require('../../services/shared/emailService');
const crypto = require('crypto');
const fs = require('fs').promises;
const path = require('path');
const { Op } = require('sequelize');

// Helper to generate a unique referral code
const generateReferralCode = () => {
    return 'QM-' + crypto.randomBytes(3).toString('hex').toUpperCase();
};

emailService.initialize().catch(err => logger.error('Failed to initialize EmailService in AuthController', err));

// Ensure we have a secret at startup.
// Using a hardcoded default in production is a critical security flaw.
if (!process.env.JWT_SECRET) {
    const nodeEnv = process.env.NODE_ENV || 'development';

    if (nodeEnv === 'production') {
        logger.error('JWT_SECRET is not defined in environment (refusing to start in production)');
        throw new Error('JWT_SECRET must be set in production');
    }

    logger.warn('JWT_SECRET is not defined; defaulting for development only (DO NOT USE IN PRODUCTION)');
    process.env.JWT_SECRET = 'development_jwt_secret_change_in_production';
}

// Generate JWT Token
const generateToken = (user) => {
    return jwt.sign(
        { id: user.id, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: '30d' }
    );
};

// @desc    Register new user
// @route   POST /api/auth/register
// @access  Public
exports.register = asyncHandler(async (req, res) => {
    // Validate request body
    const validation = registerSchema.safeParse(req.body);
    if (!validation.success) {
        logger.warn(`[AuthController] Registration validation failed: ${validation.error.errors[0].message}`);
        return res.status(400).json({ 
            error: validation.error.errors[0].message,
            details: validation.error.errors 
        });
    }

    const { name, email, password, role, phone_number, referral_code } = validation.data;
    logger.info(`[AuthController] New registration attempt: ${email}${phone_number ? ` phone=${phone_number}` : ''}`);

    // Check if user exists
    const { User } = req.app.get('models');
    const userExists = await User.findOne({ where: { email } });
    if (userExists) {
        logger.info(`[AuthController] Registration attempt for existing email: ${email}`);
        return res.status(400).json({ error: 'User already exists' });
    }

    if (phone_number) {
        const phoneInUse = await User.findOne({ where: { phoneNumber: phone_number } });
        if (phoneInUse) {
            return res.status(400).json({ error: 'Phone number is already registered.' });
        }
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Resolve referrer against the sanitized referral_code from Zod (never raw req.body).
    const referrer = referral_code
        ? await User.findOne({ where: { referralCode: referral_code } })
        : null;

    // Create user
    const user = await User.create({
        name,
        email,
        phoneNumber: phone_number || null,
        password: hashedPassword,
        role: role || 'learner',
        referralCode: generateReferralCode(),
        referredBy: referrer ? referrer.id : null,
    });

    // If referred, create a pending referral record
    if (user.referredBy) {
        const { Referral } = req.app.get('models');
        await Referral.create({
            referrerId: user.referredBy,
            referredId: user.id,
            code: referral_code,
            status: 'pending',
            rewardAmount: 5.0000 // 5 SLE
        });
    }

    // Check if user was pre-invited to any CUG groups
    if (user.phoneNumber) {
        const { GroupMember, UserGroup } = req.app.get('models');
        const invitedGroup = await GroupMember.findOne({
            where: { phoneNumber: user.phoneNumber, userId: null },
            include: [{ model: UserGroup }]
        });

        if (invitedGroup) {
            await invitedGroup.update({ userId: user.id });
            await user.update({ cugId: invitedGroup.groupId });
            logger.info(`[AuthController] User ${user.id} automatically joined CUG group ${invitedGroup.groupId}`);
        }
    }

    logger.info(`[AuthController] User registered successfully: ${user.id} (${email})`);

    // Send welcome email (async, don't block response)
    emailService.sendWelcomeEmail(user).catch(err => logger.error(`Failed to send welcome email to ${email}`, err));

    // Create wallet for new user
    const { Wallet } = req.app.get('models');
    const wallet = await Wallet.create({
        userId: user.id,
        availableBalance: 0,
        escrowBalance: 0,
        currency: 'SLE'
    });

    const token = generateToken(user);
    res.status(201).json({
        user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            wallet: {
                available_balance: parseFloat(wallet.availableBalance),
                escrow_balance: parseFloat(wallet.escrowBalance),
                currency: wallet.currency
            }
        },
        token,
    });
});

// @desc    Authenticate user via Phone (OTP)
// @route   POST /api/auth/login/phone
// @access  Public
exports.loginPhone = asyncHandler(async (req, res) => {
    const { phone_number } = req.body;
    if (!phone_number) {
        return res.status(400).json({ error: 'Phone number is required' });
    }

    // In a real implementation, we would send an OTP here
    logger.info(`[AuthController] OTP requested for phone: ${phone_number}`);
    
    // For now, we mock success
    res.status(200).json({ 
        message: 'OTP sent to mobile device.',
        mock_otp: '123456' // In dev mode only
    });
});

// @desc    Authenticate user & get token
// @route   POST /api/auth/login
// @access  Public
exports.login = asyncHandler(async (req, res) => {
    // Validate request body
    const validation = loginSchema.safeParse(req.body);
    if (!validation.success) {
        logger.warn(`[AuthController] Login validation failed: ${validation.error.errors[0].message}`);
        return res.status(400).json({ 
            error: validation.error.errors[0].message,
            details: validation.error.errors 
        });
    }

    const { email, password } = validation.data;

    // Check for user
    const { User, Wallet } = req.app.get('models');
    const user = await User.findOne({ 
        where: { email },
        include: [{ model: Wallet }]
    });

    if (!user) {
        logger.info(`[AuthController] Login attempt for non-existent user: ${email}`);
        return res.status(400).json({ error: 'Invalid credentials' });
    }

    // Check password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
        logger.info(`[AuthController] Invalid password for user: ${email}`);
        return res.status(400).json({ error: 'Invalid credentials' });
    }

    logger.info(`[AuthController] User logged in successfully: ${user.id} (${email})`);

    const token = generateToken(user);
    
    // Check if client is likely a mobile device for App Store compliance
    const userAgent = req.headers['user-agent'] || '';
    const isMobile = /iPhone|iPad|Android/i.test(userAgent);
    const disableTopUp = isMobile && process.env.COMPLIANCE_MODE === 'true';

    res.json({
        user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            wallet: user.Wallet ? {
                available_balance: parseFloat(user.Wallet.availableBalance),
                escrow_balance: parseFloat(user.Wallet.escrowBalance),
                currency: user.Wallet.currency
            } : null
        },
        token,
        config: {
            disableTopUp
        }
    });
});

// @desc    Get current user data
// @route   GET /api/auth/me
// @access  Private
exports.getMe = asyncHandler(async (req, res) => {
    const { User } = req.app.get('models');
    const user = await User.findByPk(req.user.id, {
        attributes: { exclude: ['password'] }
    });
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }
    res.json(user);
});

// @desc    Update current user profile
// @route   PUT /api/auth/account
// @access  Private
exports.updateProfile = asyncHandler(async (req, res) => {
    const { User } = req.app.get('models');
    const user = await User.findByPk(req.user.id);
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }

    const allowedUpdates = ['name', 'email', 'phoneNumber', 'avatarUrl'];
    const updates = Object.keys(req.body).reduce((acc, key) => {
        if (allowedUpdates.includes(key)) {
            acc[key] = req.body[key];
        }
        return acc;
    }, {});

    await user.update(updates);
    const updatedUser = await User.findByPk(req.user.id, {
        attributes: { exclude: ['password'] }
    });
    res.json(updatedUser);
});

// @desc    Delete current user account
// @route   DELETE /api/auth/account
// @access  Private
exports.deleteAccount = asyncHandler(async (req, res) => {
    const { User } = req.app.get('models');
    const user = await User.findByPk(req.user.id);
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }

    await user.destroy();
    res.json({ message: 'Account deleted successfully.' });
});