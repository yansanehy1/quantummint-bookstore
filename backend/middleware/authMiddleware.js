const jwt = require('jsonwebtoken');

const authenticateToken = (req, res, next) => {
    // Get token from Authorization header
    const authHeader = req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ message: 'No token, authorization denied' });
    }

    const token = authHeader.substring(7).trim();
    if (!token) {
        return res.status(401).json({ message: 'No token, authorization denied' });
    }

    try {
        // Verify token (HS256 only, no algorithm downgrade)
        const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });

        // Add user from payload
        req.user = decoded;
        next();
    } catch (err) {
        res.status(401).json({ message: 'Token is not valid' });
    }
};

const isAdmin = (req, res, next) => {
    if (req.user && req.user.role === 'admin') {
        next();
    } else {
        res.status(403).json({ message: 'Access denied. Admin role required.' });
    }
};

const isSeller = (req, res, next) => {
    if (req.user && (req.user.role === 'seller' || req.user.role === 'creator' || req.user.role === 'admin')) {
        next();
    } else {
        res.status(403).json({ message: 'Access denied. Seller/Creator role required.' });
    }
};

const requireApprovedKYC = async (req, res, next) => {
    try {
        const { User } = req.app.get('models');
        const user = await User.findByPk(req.user.id);
        
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        if (user.kycStatus !== 'approved') {
            return res.status(403).json({ 
                error: "KYC Verification Required", 
                message: "Please upload your ID and wait for admin approval before minting audiobooks for free." 
            });
        }
        next();
    } catch (error) {
        res.status(500).json({ message: 'Internal server error during KYC check' });
    }
};

module.exports = { authenticateToken, isAdmin, isSeller, requireApprovedKYC };
