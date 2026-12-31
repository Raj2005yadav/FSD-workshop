import { Router } from 'express';
import { z } from 'zod';
import {
  checkMatchConflicts,
  completeMatch,
  correctMatch,
  createMatch,
  getMatchById,
  listMatches,
  recordWalkover,
  updateMatchSchedule,
  updateMatchScore,
} from '../controllers/matchController';
import { authenticate, authorize } from '../middleware/auth';
import { requireDb } from '../middleware/requireDb';
import { validateBody, validateObjectId } from '../middleware/validate';

const router = Router();

const createMatchSchema = z.object({
  tournamentId: z.string().min(1),
  code: z.string().trim().min(2).max(24),
  round: z.string().trim().min(2).max(40),
  roundNumber: z.number().int().min(1).max(64).optional(),
  bracketSlot: z.number().int().min(1).max(64),
  teamAId: z.string().optional().nullable(),
  teamBId: z.string().optional().nullable(),
  scheduledStart: z.string().min(4),
  durationMinutes: z.number().int().min(15).max(480).optional(),
  venue: z.string().trim().min(2).max(120),
  predictionPoints: z.number().int().min(0).max(200).optional(),
});

const conflictCheckSchema = z.object({
  teamAId: z.string().optional().nullable(),
  teamBId: z.string().optional().nullable(),
  scheduledStart: z.string().min(4),
  durationMinutes: z.number().int().min(15).max(480).optional(),
  venue: z.string().trim().max(120).optional().default(''),
  excludeMatchId: z.string().optional(),
});

const scheduleSchema = z.object({
  scheduledStart: z.string().min(4).optional(),
  durationMinutes: z.number().int().min(15).max(480).optional(),
  venue: z.string().trim().min(2).max(120).optional(),
});

const scoreSchema = z.object({
  scoreA: z.number().min(0).max(9999).optional(),
  scoreB: z.number().min(0).max(9999).optional(),
  subScoreA: z.string().trim().max(40).optional(),
  subScoreB: z.string().trim().max(40).optional(),
  periodLabel: z.string().trim().max(60).optional(),
  scoreSummary: z.string().trim().max(200).optional(),
  status: z.enum(['upcoming', 'live']).optional(),
});

const completeSchema = z.object({
  winnerTeamId: z.string().min(1),
  summary: z.string().trim().max(200).optional(),
  scoreA: z.number().min(0).max(9999).optional(),
  scoreB: z.number().min(0).max(9999).optional(),
});

const walkoverSchema = z.object({
  advancingTeamId: z.string().min(1),
  reason: z.string().trim().max(200).optional(),
});

const correctSchema = z.object({
  winnerTeamId: z.string().min(1),
  reason: z.string().trim().min(3).max(240),
  scoreA: z.number().min(0).max(9999).optional(),
  scoreB: z.number().min(0).max(9999).optional(),
  summary: z.string().trim().max(200).optional(),
});

router.use(requireDb);

router.get('/', listMatches);
router.post(
  '/check-conflicts',
  authenticate,
  authorize('organiser', 'scorer'),
  validateBody(conflictCheckSchema),
  checkMatchConflicts
);
router.get('/:id', validateObjectId('id'), getMatchById);

router.post(
  '/',
  authenticate,
  authorize('organiser'),
  validateBody(createMatchSchema),
  createMatch
);
router.patch(
  '/:id',
  authenticate,
  authorize('organiser'),
  validateObjectId('id'),
  validateBody(scheduleSchema),
  updateMatchSchedule
);
router.patch(
  '/:id/score',
  authenticate,
  authorize('scorer', 'organiser'),
  validateObjectId('id'),
  validateBody(scoreSchema),
  updateMatchScore
);
router.post(
  '/:id/complete',
  authenticate,
  authorize('scorer', 'organiser'),
  validateObjectId('id'),
  validateBody(completeSchema),
  completeMatch
);
router.post(
  '/:id/walkover',
  authenticate,
  authorize('scorer', 'organiser'),
  validateObjectId('id'),
  validateBody(walkoverSchema),
  recordWalkover
);
router.patch(
  '/:id/correct',
  authenticate,
  authorize('organiser'),
  validateObjectId('id'),
  validateBody(correctSchema),
  correctMatch
);

export default router;
