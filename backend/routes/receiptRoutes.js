import express, { Router } from 'express';
import { confirmReceipt, previewReceipt, receiptLink } from '../controllers/receiptController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { MAX_RECEIPT_BYTES, RECEIPT_MIME, ReceiptError } from '../services/receiptVision.js';
import { concurrentLimit, userLimit } from '../utils/rateLimits.js';

const router = Router();
const supported = new Set(Object.values(RECEIPT_MIME));

router.use(requireAuth);
router.post('/preview', userLimit('receipt-preview', 10), concurrentLimit(2), (req, res, next) => {
    const type = req.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
    if (!supported.has(type)) throw new ReceiptError(415, 'Choose a JPEG, PNG, or WebP receipt.');
    next();
}, express.raw({ type: () => true, limit: MAX_RECEIPT_BYTES, inflate: false }), previewReceipt);
router.post('/:id/confirm', userLimit('receipt-confirm', 20), confirmReceipt);
router.get('/:id/link', userLimit('receipt-link', 30), receiptLink);

router.use((error, _req, res, next) => {
    if (error instanceof ReceiptError) return res.status(error.status).json({ message: error.message });
    if (error.type === 'entity.too.large') return res.status(413).json({ message: 'Receipt images must be 5 MB or smaller.' });
    next(error);
});

export default router;
