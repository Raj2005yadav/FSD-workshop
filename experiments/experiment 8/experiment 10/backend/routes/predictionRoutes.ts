import { Router } from 'express';
import { z } from 'zod';
import {
  getLeaderboard,
  getMatchPredictionSummary,
  getMyPredictions,
  placePrediction,
  updatePrediction,
} from '../controllers/predictionController';
import { authenticate } from '../middleware/auth';
import { requireDb } from '../middleware/requireDb';
import { validateBody, validateObjectId } from '../middleware/validate';

const router = Router();

const placePredictionSchema = z.object({
  matchId: z.string().min(1),
  selectedWinnerId: z.string().min(1),
});

const updatePredictionSchema = z.object({
  selectedWinnerId: z.string().min(1),
});

router.use(requireDb);

router.get('/leaderboard', getLeaderboard);
router.get('/match/:matchId/summary', validateObjectId('matchId'), getMatchPredictionSummary);
router.get('/me', authenticate, getMyPredictions);
router.post('/', authenticate, validateBody(placePredictionSchema), placePrediction);
router.patch(
  '/:id',
  authenticate,
  validateObjectId('id'),
  validateBody(updatePredictionSchema),
  updatePrediction
);

export default router;
