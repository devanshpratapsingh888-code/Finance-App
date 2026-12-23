import express, { Router } from 'express';
import {
    createTransaction, deleteTransaction, getTransaction, listTransactions, reviewUnusualSpending, updateTransaction,
} from '../controllers/transactionController.js';
import { exportTransactionsCsv, importTransactionsCsv, requireCsv } from '../controllers/transactionCsvController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { CSV_MAX_BYTES } from '../utils/csv.js';
import { concurrentLimit, userLimit } from '../utils/rateLimits.js';

const router = Router();
const limitTransactionWrites = userLimit('transaction-writes', 60);

router.use(requireAuth);
router.get('/', listTransactions);
router.get('/export', userLimit('csv-export', 10), concurrentLimit(4), exportTransactionsCsv);
router.post('/import',
    userLimit('csv-import', 20), concurrentLimit(4),
    requireCsv,
    express.raw({ type: 'text/csv', limit: CSV_MAX_BYTES, inflate: false }),
    importTransactionsCsv);
router.get('/:id', getTransaction);
router.post('/', limitTransactionWrites, createTransaction);
router.put('/:id', limitTransactionWrites, updateTransaction);
router.patch('/:id/unusual-spending', reviewUnusualSpending);
router.delete('/:id', deleteTransaction);

export default router;
