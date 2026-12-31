import { Router } from 'express';
import { z } from 'zod';
import {
  getTeamById,
  listTeams,
  registerTeam,
  updateTeamStatus,
  withdrawTeam,
} from '../controllers/teamController';
import { authenticate, authorize } from '../middleware/auth';
import { requireDb } from '../middleware/requireDb';
import { validateBody, validateObjectId } from '../middleware/validate';

const router = Router();

const playerSchema = z.object({
  name: z.string().trim().min(1).max(80),
  rollNo: z.string().trim().min(1).max(30),
  position: z.string().trim().max(50).optional().default('Player'),
});

const registerTeamSchema = z.object({
  name: z.string().trim().min(2).max(80),
  shortName: z.string().trim().max(4).optional(),
  tournamentId: z.string().min(1),
  department: z.string().trim().min(2).max(80),
  captainName: z.string().trim().min(2).max(80),
  captainRollNo: z.string().trim().min(2).max(30),
  players: z.array(playerSchema).min(1).max(20),
});

const statusSchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected']),
});

router.use(requireDb);

router.get('/', listTeams);
router.get('/:id', validateObjectId('id'), getTeamById);

router.post('/', authenticate, validateBody(registerTeamSchema), registerTeam);
router.patch(
  '/:id/status',
  authenticate,
  authorize('organiser'),
  validateObjectId('id'),
  validateBody(statusSchema),
  updateTeamStatus
);
router.post('/:id/withdraw', authenticate, validateObjectId('id'), withdrawTeam);

export default router;
