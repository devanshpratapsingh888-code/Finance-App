import { Router } from 'express';
import { createBudget, deleteBudget, getBudget, listBudgets, updateBudget } from '../controllers/budgetController.js';
import { dismissBudgetSuggestion, listBudgetSuggestions } from '../controllers/budgetSuggestionController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { userLimit } from '../utils/rateLimits.js';

const router = Router();

router.use(requireAuth);
router.get('/', listBudgets);
router.get('/suggestions', userLimit('budget-suggestions', 30), listBudgetSuggestions);
router.post('/suggestions/:categoryId/dismiss', userLimit('budget-suggestion-dismissals', 30), dismissBudgetSuggestion);
router.get('/:id', getBudget);
router.post('/', createBudget);
router.put('/:id', updateBudget);
router.delete('/:id', deleteBudget);

export default router;
