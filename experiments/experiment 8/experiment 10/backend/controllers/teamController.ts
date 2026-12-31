import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { TeamModel } from '../models/Team';
import { TournamentModel } from '../models/Tournament';
import { escapeRegex } from '../middleware/validate';
import { handleTeamWithdrawal } from '../services/bracketService';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

const VALID_STATUSES = ['pending', 'approved', 'rejected', 'withdrawn'];

export const listTeams = asyncHandler(async (req: Request, res: Response) => {
  const filter: Record<string, unknown> = {};

  if (typeof req.query.tournamentId === 'string') {
    if (!mongoose.Types.ObjectId.isValid(req.query.tournamentId)) {
      throw new ApiError(400, 'Invalid tournamentId query parameter.');
    }
    filter.tournament = req.query.tournamentId;
  }
  if (typeof req.query.status === 'string' && VALID_STATUSES.includes(req.query.status)) {
    filter.status = req.query.status;
  }
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
    filter.$or = [{ name: regex }, { captainName: regex }, { department: regex }];
  }

  const teams = await TeamModel.find(filter)
    .populate('tournament', 'name code sport format status')
    .populate('captain', 'name email rollNo')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: teams.length,
    teams: teams.map((t) => t.toJSON()),
  });
});

export const getTeamById = asyncHandler(async (req: Request, res: Response) => {
  const team = await TeamModel.findById(req.params.id)
    .populate('tournament', 'name code sport format status')
    .populate('captain', 'name email rollNo');

  if (!team) {
    throw new ApiError(404, 'Team not found.');
  }

  res.status(200).json({
    success: true,
    team: team.toJSON(),
  });
});

export const registerTeam = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, 'Authentication required.');

  const { name, shortName, tournamentId, department, captainName, captainRollNo, players } =
    req.body as {
      name: string;
      shortName?: string;
      tournamentId: string;
      department: string;
      captainName: string;
      captainRollNo: string;
      players: Array<{ name: string; rollNo: string; position?: string }>;
    };

  if (!mongoose.Types.ObjectId.isValid(tournamentId)) {
    throw new ApiError(400, 'Invalid tournament identifier.');
  }

  const tournament = await TournamentModel.findById(tournamentId);
  if (!tournament) {
    throw new ApiError(404, 'Tournament not found.');
  }
  if (tournament.status === 'completed') {
    throw new ApiError(400, 'Registration is closed for completed tournaments.');
  }

  // Enforce registration window for non-organisers when dates are configured
  const now = new Date();
  if (req.user.role !== 'organiser') {
    if (tournament.registrationStartDate && now < tournament.registrationStartDate) {
      throw new ApiError(
        400,
        `Registration opens on ${tournament.registrationStartDate.toISOString().slice(0, 10)}.`
      );
    }
    if (tournament.registrationEndDate) {
      const regEndInclusive = new Date(tournament.registrationEndDate);
      regEndInclusive.setUTCHours(23, 59, 59, 999);
      if (now > regEndInclusive) {
        throw new ApiError(
          400,
          `Registration closed on ${tournament.registrationEndDate.toISOString().slice(0, 10)}.`
        );
      }
    }
  }

  // Case-insensitive duplicate team name check inside this tournament
  const duplicateTeam = await TeamModel.findOne({
    tournament: tournament._id,
    name: new RegExp(`^${escapeRegex(name.trim())}$`, 'i'),
  });
  if (duplicateTeam) {
    throw new ApiError(
      409,
      `A team named "${duplicateTeam.name}" is already registered in this tournament.`
    );
  }

  // Roster validation: ensure non-empty names/roll numbers and no duplicate roll numbers
  const seenRolls = new Set<string>();
  const normalizedPlayers = players.map((p, idx) => {
    const pName = p.name?.trim();
    const pRoll = p.rollNo?.trim().toUpperCase();
    if (!pName || !pRoll) {
      throw new ApiError(400, `Player #${idx + 1} must include both name and roll number.`);
    }
    if (seenRolls.has(pRoll)) {
      throw new ApiError(400, `Duplicate player roll number "${pRoll}" in team roster.`);
    }
    seenRolls.add(pRoll);
    return {
      name: pName,
      rollNo: pRoll,
      position: p.position?.trim() || 'Player',
    };
  });

  const activeTeamCount = await TeamModel.countDocuments({
    tournament: tournament._id,
    status: { $in: ['pending', 'approved'] },
  });
  if (activeTeamCount >= tournament.maxTeams) {
    throw new ApiError(409, 'This tournament has already reached its maximum team capacity.');
  }

  const normalizedShort = (shortName?.trim() || name.trim().slice(0, 3)).toUpperCase().slice(0, 4);

  const team = await TeamModel.create({
    name: name.trim(),
    shortName: normalizedShort,
    tournament: tournament._id,
    sport: tournament.sport,
    department: department.trim(),
    captain: req.user._id,
    captainName: captainName.trim(),
    captainRollNo: captainRollNo.trim().toUpperCase(),
    players: normalizedPlayers,
    // Organisers can approve immediately; self-registered teams enter as 'pending'
    status: req.user.role === 'organiser' ? 'approved' : 'pending',
  });

  res.status(201).json({
    success: true,
    message:
      team.status === 'approved'
        ? 'Team registered and approved.'
        : 'Team registration submitted for organiser approval.',
    team: team.toJSON(),
  });
});

export const updateTeamStatus = asyncHandler(async (req: Request, res: Response) => {
  const { status } = req.body as { status: 'approved' | 'rejected' | 'pending' };
  const team = await TeamModel.findById(req.params.id);

  if (!team) {
    throw new ApiError(404, 'Team not found.');
  }

  if (team.status === 'withdrawn') {
    throw new ApiError(400, 'Withdrawn teams cannot be re-approved or altered.');
  }

  if (status === 'approved' && team.status !== 'approved') {
    const tournament = await TournamentModel.findById(team.tournament);
    if (tournament) {
      const approvedCount = await TeamModel.countDocuments({
        tournament: tournament._id,
        status: 'approved',
      });
      if (approvedCount >= tournament.maxTeams) {
        throw new ApiError(
          409,
          `Cannot approve "${team.name}" — tournament already has ${approvedCount}/${tournament.maxTeams} approved teams.`
        );
      }
    }
  }

  team.status = status;
  await team.save();

  res.status(200).json({
    success: true,
    message: `Team '${team.name}' marked as ${status}.`,
    team: team.toJSON(),
  });
});

export const withdrawTeam = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, 'Authentication required.');

  const existing = await TeamModel.findById(req.params.id);
  if (!existing) {
    throw new ApiError(404, 'Team not found.');
  }

  // Only an organiser or the team's own captain can withdraw
  const isOwner = String(existing.captain) === String(req.user._id);
  if (req.user.role !== 'organiser' && !isOwner) {
    throw new ApiError(403, 'Only the team captain or an organiser can withdraw this team.');
  }

  const result = await handleTeamWithdrawal(req.params.id, req.user._id);

  const walkoverApplied = result.walkoverMatchCodes.length > 0;
  let message = `Team "${result.team.name}" withdrawn successfully.`;
  if (walkoverApplied) {
    message = `Team withdrawn. Walkover applied to ${result.walkoverMatchCodes.join(', ')}.`;
  }
  if (result.preservedCompletedMatches > 0) {
    message += ` ${result.preservedCompletedMatches} completed match(es) preserved unchanged.`;
  }
  if (result.pendingSlotMatches.length > 0) {
    message += ` ${result.pendingSlotMatches.join(', ')} flagged for organiser resolution.`;
  }

  res.status(200).json({
    success: true,
    message,
    walkoverApplied,
    walkoverMatchCodes: result.walkoverMatchCodes,
    preservedCompletedMatches: result.preservedCompletedMatches,
    pendingSlotMatches: result.pendingSlotMatches,
    team: result.team.toJSON(),
  });
});
