import { Router } from 'express';
import { changePassword, deleteAccount, exportAccount, updateProfile } from '../controllers/userController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { concurrentLimit, userLimit } from '../utils/rateLimits.js';

const router = Router();
const passwordConfirmationLimit = userLimit('account-password-confirmation', 10, 15 * 60_000);

router.use(requireAuth);
router.put('/me', updateProfile);
router.put('/me/password', passwordConfirmationLimit, changePassword);
router.get('/me/export', userLimit('account-export', 3), concurrentLimit(4), exportAccount);
router.delete('/me', passwordConfirmationLimit, deleteAccount);

export default router;
