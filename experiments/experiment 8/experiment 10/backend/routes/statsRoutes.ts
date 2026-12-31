import { Router } from 'express';
import { getLeaderboard } from '../controllers/predictionController';
import { getTournamentStats } from '../controllers/statsController';
import { requireDb } from '../middleware/requireDb';

const router = Router();

router.get('/leaderboard', requireDb, getLeaderboard);
router.get('/stats', requireDb, getTournamentStats);

export default router;
