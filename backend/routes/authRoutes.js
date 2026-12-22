import { Router } from 'express';
import {
    login, logout, me, refresh, register, validateRegistrationEmail, verifyRegistration,
} from '../controllers/authController.js';
import { forgotPassword, resetPassword, validateResetEmail } from '../controllers/passwordResetController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { requestLimit } from '../utils/rateLimits.js';
import { isValidEmail } from '../utils/userAccount.js';

export default function createAuthRouter() {
    const router = Router();

    const loginEmail = (req) => typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    router.post('/register', requestLimit('registration-ip', 20), validateRegistrationEmail,
        requestLimit('registration-address', 3, { keyGenerator: (req) => req.registrationEmail }), register);
    router.post('/verify-email', requestLimit('registration-verification-ip', 20), verifyRegistration);
    router.post('/login', requestLimit('login-ip', 20), requestLimit('login-address', 30, {
        keyGenerator: loginEmail,
        skip: (req) => !isValidEmail(loginEmail(req)),
    }), login);
    router.post('/refresh', requestLimit('refresh-ip', 120, { windowMs: 60_000 }), refresh);
    router.post('/logout', requestLimit('logout-ip', 120, { windowMs: 60_000 }), logout);
    router.get('/me', requireAuth, me);
    router.post('/forgot-password',
        requestLimit('forgot-password-ip', 10),
        validateResetEmail,
        requestLimit('forgot-password-address', 3, { keyGenerator: (req) => req.resetEmail }),
        forgotPassword);
    router.post('/reset-password', requestLimit('reset-password-ip', 20), resetPassword);

    return router;
}
