import { Router } from 'express';
import { categories, loadAnalyticsContext, monthly, summary, yearly } from '../controllers/analyticsController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { userLimit } from '../utils/rateLimits.js';

const router = Router();

router.use(requireAuth, userLimit('analytics', 60), loadAnalyticsContext);
router.get('/summary', summary);
router.get('/monthly', monthly);
router.get('/categories', categories);
router.get('/yearly', yearly);

export default router;
