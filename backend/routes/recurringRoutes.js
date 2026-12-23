import { Router } from 'express';
import { confirmRecurring, listRecurring, stopRecurring } from '../controllers/recurringController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { userLimit } from '../utils/rateLimits.js';

const router = Router();
router.use(requireAuth, userLimit('recurring-expenses', 30));
router.get('/', listRecurring);
router.post('/', confirmRecurring);
router.patch('/:id/stop', stopRecurring);

export default router;
