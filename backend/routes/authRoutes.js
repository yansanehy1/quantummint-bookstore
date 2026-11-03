const express = require('express');
const router = express.Router();
const { register, login, loginPhone, getMe, updateProfile, deleteAccount } = require('../controllers/authController');
const { authenticateToken } = require('../middleware/authMiddleware');

router.post('/register', register);
router.post('/login', login);
router.post('/login/phone', loginPhone);
router.get('/me', authenticateToken, getMe);
router.put('/account', authenticateToken, updateProfile);
router.delete('/account', authenticateToken, deleteAccount);

module.exports = router;
