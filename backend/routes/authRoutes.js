const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { auth, optionalAuth } = require('../middleware/auth');
const { requireAdmin, requireOwnerOrAdmin } = require('../middleware/rbac');
const { otpLimiter, authAttemptLimiter } = require('../middleware/rateLimiter');

router.post('/register', authAttemptLimiter, authController.register);
router.post('/signup', authAttemptLimiter, authController.register);
router.post('/login', authAttemptLimiter, authController.login);

router.post('/google', authAttemptLimiter, authController.googleAuth);
router.post('/google/verify-otp', otpLimiter, authController.verifyGoogleOtp);
router.get('/google/config', authController.getGoogleConfig);
router.post('/google/config', auth, requireAdmin, authController.saveGoogleConfig);
router.get('/google/accounts', optionalAuth, authController.getRecentGoogleAccounts);

router.post('/send-otp', otpLimiter, authController.sendOtp);
router.post('/verify-otp', authAttemptLimiter, authController.verifyOtp);
router.get('/verification-status', auth, authController.getVerificationStatus);

router.post('/forgot-password', otpLimiter, authController.forgotPassword);
router.post('/reset-password', authAttemptLimiter, authController.resetPassword);

router.get('/appwrite/config', authController.getAppwriteStatus);
router.post('/appwrite/send-otp', otpLimiter, authController.appwriteSendOtp);
router.post('/appwrite/verify-otp', authAttemptLimiter, authController.appwriteVerifyOtp);

router.get('/me', auth, authController.getMe);

router.get('/owner/team', auth, requireOwnerOrAdmin, authController.listOwnerTeam);
router.post('/owner/team', auth, requireOwnerOrAdmin, authController.createOwnerTeamMember);
router.delete('/owner/team/:email', auth, requireOwnerOrAdmin, authController.revokeOwnerTeamMember);

module.exports = router;
