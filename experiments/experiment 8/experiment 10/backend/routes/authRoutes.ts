import { Router } from 'express';
import { z } from 'zod';
import {
  bootstrapOrganiser,
  getBootstrapStatus,
  getMe,
  listUsers,
  login,
  logout,
  register,
  updateMe,
  updateUserRole,
} from '../controllers/authController';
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

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  rollNo: z.string().trim().max(30).optional(),
  branch: z.string().trim().max(80).optional(),
  section: z.string().trim().max(40).optional(),
  favoriteSport: sportEnum.optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const updateMeSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  rollNo: z.string().trim().max(30).optional(),
  branch: z.string().trim().max(80).optional(),
  section: z.string().trim().max(40).optional(),
  semester: z.string().trim().max(40).optional(),
  favoriteSport: sportEnum.optional(),
});

const updateRoleSchema = z.object({
  role: z.enum(['organiser', 'scorer', 'fan']),
});

router.use(requireDb);

router.get('/bootstrap-status', getBootstrapStatus);
router.post('/bootstrap-organiser', validateBody(registerSchema), bootstrapOrganiser);
router.post('/register', validateBody(registerSchema), register);
router.post('/login', validateBody(loginSchema), login);
router.post('/logout', authenticate, logout);
router.get('/me', authenticate, getMe);
router.patch('/me', authenticate, validateBody(updateMeSchema), updateMe);

// Organiser-only user management
router.get('/users', authenticate, authorize('organiser'), listUsers);
router.patch(
  '/users/:id/role',
  authenticate,
  authorize('organiser'),
  validateObjectId('id'),
  validateBody(updateRoleSchema),
  updateUserRole
);

export default router;
