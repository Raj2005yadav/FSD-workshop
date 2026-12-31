import { Router } from 'express';
import { z } from 'zod';
import {
  createTournament,
  deleteTournament,
  generateBracket,
  getTournamentById,
  getTournamentStandings,
  listTournaments,
  updateTournament,
} from '../controllers/tournamentController';
import { authenticate, authorize } from '../middleware/auth';
import { requireDb } from '../middleware/requireDb';
import { validateBody, validateObjectId } from '../middleware/validate';

const router = Router();

const sportEnum = z.enum([
  'Cricket',
  'Football',
  'Valorant',
  'BGMI',
  'Badminton',
  'Table Tennis',
]);

const createTournamentSchema = z.object({
  name: z.string().trim().min(3).max(120),
  sport: sportEnum,
  format: z.enum(['Knockout', 'Round-Robin']),
  registrationStartDate: z.string().optional().nullable(),
  registrationEndDate: z.string().optional().nullable(),
  startDate: z.string().min(4),
  endDate: z.string().min(4),
  matchDurationMinutes: z.number().int().min(15).max(480).optional(),
  breakMinutes: z.number().int().min(0).max(240).optional(),
  venue: z.string().trim().min(2).max(120),
  maxTeams: z.number().int().min(2).max(64).default(8),
  description: z.string().trim().max(1000).optional(),
  prizeNote: z.string().trim().max(240).optional(),
  rules: z.array(z.string().trim().min(1).max(300)).optional(),
  featured: z.boolean().optional(),
});

const updateTournamentSchema = createTournamentSchema
  .partial()
  .extend({
    status: z.enum(['upcoming', 'live', 'completed']).optional(),
  });

const generateBracketSchema = z.object({
  startDate: z.string().optional(),
  matchDurationMinutes: z.number().int().min(15).max(480).optional(),
  breakMinutes: z.number().int().min(0).max(240).optional(),
  venue: z.string().trim().min(2).max(120).optional(),
  replaceExisting: z.boolean().optional(),
});

router.use(requireDb);

router.get('/', listTournaments);
router.get('/:id', validateObjectId('id'), getTournamentById);
router.get('/:id/standings', validateObjectId('id'), getTournamentStandings);

router.post(
  '/',
  authenticate,
  authorize('organiser'),
  validateBody(createTournamentSchema),
  createTournament
);
router.post(
  '/:id/generate-bracket',
  authenticate,
  authorize('organiser'),
  validateObjectId('id'),
  validateBody(generateBracketSchema),
  generateBracket
);
router.patch(
  '/:id',
  authenticate,
  authorize('organiser'),
  validateObjectId('id'),
  validateBody(updateTournamentSchema),
  updateTournament
);
router.delete(
  '/:id',
  authenticate,
  authorize('organiser'),
  validateObjectId('id'),
  deleteTournament
);

export default router;
