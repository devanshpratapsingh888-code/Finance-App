import { Router } from 'express';
import {
    countUnread, deleteNotification, listNotifications, markAllNotificationsRead, markNotificationRead,
} from '../controllers/notificationController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);
router.get('/', listNotifications);
router.get('/unread-count', countUnread);
router.patch('/read-all', markAllNotificationsRead);
router.patch('/:id/read', markNotificationRead);
router.delete('/:id', deleteNotification);

export default router;
