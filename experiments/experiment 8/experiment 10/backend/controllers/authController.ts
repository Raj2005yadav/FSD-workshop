import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import { UserModel, type UserRole } from '../models/User';
import { signAccessToken } from '../middleware/auth';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

const SALT_ROUNDS = 12;

export const getBootstrapStatus = asyncHandler(async (_req: Request, res: Response) => {
  const hasOrganiser = Boolean(await UserModel.exists({ role: 'organiser' }));
  res.status(200).json({
    success: true,
    hasOrganiser,
  });
});

export const bootstrapOrganiser = asyncHandler(async (req: Request, res: Response) => {
  // One-time setup: permanently disabled as soon as any organiser exists in MongoDB.
  const organiserExists = await UserModel.exists({ role: 'organiser' });
  if (organiserExists) {
    throw new ApiError(
      403,
      'An organiser account has already been configured. Please sign in or register as a fan.'
    );
  }

  const { name, email, password, rollNo, branch, section, favoriteSport } = req.body as {
    name: string;
    email: string;
    password: string;
    rollNo?: string;
    branch?: string;
    section?: string;
    favoriteSport?: string;
  };

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await UserModel.findOne({ email: normalizedEmail });
  if (existing) {
    throw new ApiError(409, 'An account with this email address already exists.');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await UserModel.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: 'organiser',
    rollNo: rollNo?.trim().toUpperCase() || 'ORG-001',
    branch: branch?.trim() || 'CSE – Data Science',
    section: section?.trim() || 'Sports Committee',
    semester: 'Coordinator',
    favoriteSport: favoriteSport || 'Cricket',
  });

  const token = signAccessToken(user);

  res.status(201).json({
    success: true,
    message: 'Initial organiser account created. One-time setup is now locked.',
    token,
    user: user.toJSON(),
  });
});

export const register = asyncHandler(async (req: Request, res: Response) => {
  const { name, email, password, rollNo, branch, section, favoriteSport } = req.body as {
    name: string;
    email: string;
    password: string;
    rollNo?: string;
    branch?: string;
    section?: string;
    favoriteSport?: string;
  };

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await UserModel.findOne({ email: normalizedEmail });
  if (existing) {
    throw new ApiError(409, 'An account with this email address already exists.');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  // SECURITY: Never trust a role supplied by the frontend during self-registration.
  // Self-registered accounts are always created with the lowest-privilege 'fan' role.
  const user = await UserModel.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: 'fan',
    rollNo: rollNo?.trim().toUpperCase() || 'TBD',
    branch: branch?.trim() || 'CSE – Data Science',
    section: section?.trim() || 'CSE-DS-C',
    semester: 'Semester III',
    favoriteSport: favoriteSport || 'Cricket',
  });

  const token = signAccessToken(user);

  res.status(201).json({
    success: true,
    message: 'Account registered successfully.',
    token,
    user: user.toJSON(),
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body as { email: string; password: string };
  const normalizedEmail = email.trim().toLowerCase();

  // Explicitly select passwordHash (excluded by default on schema)
  const user = await UserModel.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const token = signAccessToken(user);

  res.status(200).json({
    success: true,
    message: 'Signed in successfully.',
    token,
    user: user.toJSON(),
  });
});

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, 'Authentication required.');
  res.status(200).json({
    success: true,
    user: req.user.toJSON(),
  });
});

export const updateMe = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, 'Authentication required.');

  const { name, branch, section, semester, favoriteSport, rollNo } = req.body as {
    name?: string;
    branch?: string;
    section?: string;
    semester?: string;
    favoriteSport?: string;
    rollNo?: string;
  };

  if (name !== undefined) req.user.name = name.trim();
  if (branch !== undefined) req.user.branch = branch.trim();
  if (section !== undefined) req.user.section = section.trim();
  if (semester !== undefined) req.user.semester = semester.trim();
  if (rollNo !== undefined) req.user.rollNo = rollNo.trim().toUpperCase();
  if (favoriteSport !== undefined) {
    req.user.favoriteSport = favoriteSport as typeof req.user.favoriteSport;
  }

  await req.user.save();

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully.',
    user: req.user.toJSON(),
  });
});

export const logout = asyncHandler(async (_req: Request, res: Response) => {
  // Stateless Bearer JWT logout: client discards token held in memory.
  res.status(200).json({
    success: true,
    message: 'Logged out successfully. Discard the access token on the client.',
  });
});

export const listUsers = asyncHandler(async (_req: Request, res: Response) => {
  const users = await UserModel.find().sort({ createdAt: -1 }).select('-passwordHash');
  res.status(200).json({
    success: true,
    count: users.length,
    users: users.map((u) => u.toJSON()),
  });
});

export const updateUserRole = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { role } = req.body as { role: UserRole };

  const target = await UserModel.findById(id);
  if (!target) {
    throw new ApiError(404, 'User not found.');
  }

  if (String(target._id) === String(req.user?._id) && role !== 'organiser') {
    throw new ApiError(400, 'Organisers cannot demote their own active account.');
  }

  target.role = role;
  await target.save();

  res.status(200).json({
    success: true,
    message: `Updated ${target.name}'s role to ${role}.`,
    user: target.toJSON(),
  });
});
