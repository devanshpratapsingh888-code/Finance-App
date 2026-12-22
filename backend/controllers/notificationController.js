import mongoose from 'mongoose';
import Notification from '../models/Notification.js';

const PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 50;

function visibleNotifications(userId) {
    return { userId, deletedAt: null };
}

function readPositiveInteger(value, fallback) {
    if (value === undefined) return fallback;
    if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
    const number = Number(value);
    return Number.isSafeInteger(number) && number > 0 ? number : null;
}

function notificationResponse({ _id, title, message, type, isRead, createdAt }) {
    return { id: _id.toString(), title, message, type, isRead, createdAt };
}

function sendNotFound(res) {
    return res.status(404).json({ message: 'Notification not found' });
}

export async function listNotifications(req, res) {
    const page = readPositiveInteger(req.query.page, 1);
    const requestedLimit = readPositiveInteger(req.query.limit, PAGE_SIZE);
    const limit = Math.min(requestedLimit, MAX_PAGE_SIZE);
    const skip = (page - 1) * limit;
    if (!page || !limit || !Number.isSafeInteger(skip)) {
        return res.status(400).json({ message: 'page and limit must be positive integers within the supported range' });
    }

    const filter = visibleNotifications(req.userId);
    const [items, total] = await Promise.all([
        Notification.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
        Notification.countDocuments(filter),
    ]);
    res.json({ items: items.map(notificationResponse), total, page, limit });
}

export async function countUnread(req, res) {
    const unreadCount = await Notification.countDocuments({ ...visibleNotifications(req.userId), isRead: false });
    res.json({ unreadCount });
}

export async function markNotificationRead(req, res) {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendNotFound(res);
    const notification = await Notification.findOneAndUpdate(
        { ...visibleNotifications(req.userId), _id: req.params.id },
        { $set: { isRead: true } },
        { returnDocument: 'after' },
    ).lean();
    if (!notification) return sendNotFound(res);
    res.json({ notification: notificationResponse(notification) });
}

export async function markAllNotificationsRead(req, res) {
    const { modifiedCount } = await Notification.updateMany(
        { ...visibleNotifications(req.userId), isRead: false },
        { $set: { isRead: true } },
    );
    res.json({ updated: modifiedCount });
}

export async function deleteNotification(req, res) {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendNotFound(res);
    // Keep the budget threshold record so dismissing it cannot generate the same alert again.
    const { matchedCount } = await Notification.updateOne(
        { ...visibleNotifications(req.userId), _id: req.params.id },
        { $set: { deletedAt: new Date() } },
    );
    if (!matchedCount) return sendNotFound(res);
    res.sendStatus(204);
}
