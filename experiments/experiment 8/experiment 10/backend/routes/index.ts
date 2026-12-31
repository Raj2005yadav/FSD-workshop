import { Router } from 'express';
import { getDbStatus } from '../config/db';
import authRoutes from './authRoutes';
import matchRoutes from './matchRoutes';
import predictionRoutes from './predictionRoutes';
import statsRoutes from './statsRoutes';
import teamRoutes from './teamRoutes';
import tournamentRoutes from './tournamentRoutes';

const router = Router();

router.get('/health', (_req, res) => {
  const db = getDbStatus();
  res.status(db.connected ? 200 : 503).json({
    success: db.connected,
    service: 'bracketbuzz-api',
    phase: 2,
    database: db.connected ? 'connected' : 'disconnected',
    configured: db.configured,
    message: db.connected
      ? 'API and MongoDB are connected.'
      : db.error || 'MongoDB is not connected.',
  });
});

router.use('/auth', authRoutes);
router.use('/tournaments', tournamentRoutes);
router.use('/teams', teamRoutes);
router.use('/matches', matchRoutes);
router.use('/predictions', predictionRoutes);
router.use('/', statsRoutes);

export default router;
