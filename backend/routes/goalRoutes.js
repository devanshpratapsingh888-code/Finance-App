import { Router } from 'express';
import { addGoalFunds, createGoal, deleteGoal, getGoal, listGoals, updateGoal } from '../controllers/goalController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);
router.get('/', listGoals);
router.post('/', createGoal);
router.get('/:id', getGoal);
router.put('/:id', updateGoal);
router.delete('/:id', deleteGoal);
router.post('/:id/add-funds', addGoalFunds);

export default router;
