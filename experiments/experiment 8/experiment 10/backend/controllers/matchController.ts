import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { MatchModel } from '../models/Match';
import { TeamModel } from '../models/Team';
import { TournamentModel } from '../models/Tournament';
import {
  emitMatchLocked,
  emitResultConfirmed,
  emitScoreUpdated,
} from '../realtime/socketServer';
import {
  correctMatchResult,
  finalizeMatchAndAdvance,
  validateMatchTransition,
  validateScoreInput,
} from '../services/bracketService';
import { checkTeamScheduleConflicts } from '../services/scheduleGuard';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

const VALID_STATUSES = ['upcoming', 'live', 'completed', 'walkover'];
const VALID_SPORTS = ['Cricket', 'Football', 'Valorant', 'BGMI', 'Badminton', 'Table Tennis'];

export const listMatches = asyncHandler(async (req: Request, res: Response) => {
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
  if (typeof req.query.sport === 'string' && VALID_SPORTS.includes(req.query.sport)) {
    filter.sport = req.query.sport;
  }

  const matches = await MatchModel.find(filter)
    .populate('tournament', 'name code sport format status')
    .populate('scorer', 'name email')
    .sort({ roundNumber: 1, scheduledStart: 1, bracketSlot: 1 });

  res.status(200).json({
    success: true,
    count: matches.length,
    matches: matches.map((m) => m.toJSON()),
  });
});

export const getMatchById = asyncHandler(async (req: Request, res: Response) => {
  const match = await MatchModel.findById(req.params.id)
    .populate('tournament', 'name code sport format status venue')
    .populate('winner', 'name shortName department')
    .populate('scorer', 'name email');

  if (!match) {
    throw new ApiError(404, 'Match not found.');
  }

  res.status(200).json({
    success: true,
    match: match.toJSON(),
  });
});

export const checkMatchConflicts = asyncHandler(async (req: Request, res: Response) => {
  const { teamAId, teamBId, scheduledStart, durationMinutes, venue, excludeMatchId } = req.body as {
    teamAId?: string | null;
    teamBId?: string | null;
    scheduledStart: string;
    durationMinutes?: number;
    venue: string;
    excludeMatchId?: string;
  };

  const parsedDate = new Date(scheduledStart);
  if (Number.isNaN(parsedDate.getTime())) {
    throw new ApiError(400, 'Please provide a valid scheduledStart timestamp.');
  }

  if (teamAId && teamBId && teamAId === teamBId) {
    throw new ApiError(400, 'A team cannot play against itself.');
  }

  const conflicts = await checkTeamScheduleConflicts({
    teamIds: [teamAId, teamBId].filter(Boolean) as string[],
    scheduledStart: parsedDate,
    durationMinutes: durationMinutes ?? 60,
    venue: venue || '',
    excludeMatchId,
  });

  res.status(200).json({
    success: true,
    hasConflict: conflicts.some((c) => c.severity === 'error'),
    hasWarning: conflicts.some((c) => c.severity === 'warning'),
    conflicts,
  });
});

export const createMatch = asyncHandler(async (req: Request, res: Response) => {
  const {
    tournamentId,
    code,
    round,
    roundNumber,
    bracketSlot,
    teamAId,
    teamBId,
    scheduledStart,
    durationMinutes,
    venue,
    predictionPoints,
  } = req.body;

  if (!mongoose.Types.ObjectId.isValid(tournamentId)) {
    throw new ApiError(400, 'Invalid tournamentId.');
  }
  const tournament = await TournamentModel.findById(tournamentId);
  if (!tournament) {
    throw new ApiError(404, 'Tournament not found.');
  }

  if (teamAId && teamBId && teamAId === teamBId) {
    throw new ApiError(400, 'A team cannot be scheduled to play against itself.');
  }

  const teamA =
    teamAId && mongoose.Types.ObjectId.isValid(teamAId) ? await TeamModel.findById(teamAId) : null;
  const teamB =
    teamBId && mongoose.Types.ObjectId.isValid(teamBId) ? await TeamModel.findById(teamBId) : null;

  if (teamA && teamA.status !== 'approved') {
    throw new ApiError(400, `Team "${teamA.name}" is not approved and cannot enter fixtures.`);
  }
  if (teamB && teamB.status !== 'approved') {
    throw new ApiError(400, `Team "${teamB.name}" is not approved and cannot enter fixtures.`);
  }

  // Duplicate pairing check within the same tournament
  if (teamA && teamB) {
    const duplicateFixture = await MatchModel.findOne({
      tournament: tournament._id,
      $or: [
        { 'teamA.team': teamA._id, 'teamB.team': teamB._id },
        { 'teamA.team': teamB._id, 'teamB.team': teamA._id },
      ],
    });
    if (duplicateFixture) {
      throw new ApiError(
        409,
        `Duplicate fixture: ${teamA.name} vs ${teamB.name} is already scheduled (${duplicateFixture.code}).`
      );
    }
  }

  const parsedStart = new Date(scheduledStart);
  if (Number.isNaN(parsedStart.getTime())) {
    throw new ApiError(400, 'Invalid scheduledStart date/time.');
  }
  const matchDuration = durationMinutes ?? tournament.matchDurationMinutes ?? 60;

  // Schedule Guard overlap check
  const conflicts = await checkTeamScheduleConflicts({
    teamIds: [teamA ? String(teamA._id) : '', teamB ? String(teamB._id) : ''].filter(Boolean),
    scheduledStart: parsedStart,
    durationMinutes: matchDuration,
    venue: venue.trim(),
  });
  const blocking = conflicts.filter((c) => c.severity === 'error');
  if (blocking.length > 0) {
    throw new ApiError(409, blocking[0].message, conflicts);
  }

  const match = await MatchModel.create({
    code: code.trim().toUpperCase(),
    tournament: tournament._id,
    sport: tournament.sport,
    round,
    roundNumber: roundNumber ?? 1,
    bracketSlot,
    teamA: {
      team: teamA?._id ?? null,
      name: teamA?.name ?? 'TBD',
      shortName: teamA?.shortName ?? 'TBD',
      score: 0,
    },
    teamB: {
      team: teamB?._id ?? null,
      name: teamB?.name ?? 'TBD',
      shortName: teamB?.shortName ?? 'TBD',
      score: 0,
    },
    scheduledStart: parsedStart,
    durationMinutes: matchDuration,
    venue: venue.trim(),
    status: 'upcoming',
    predictionPoints: predictionPoints ?? 25,
  });

  res.status(201).json({
    success: true,
    message: 'Match fixture created.',
    warnings: conflicts.filter((c) => c.severity === 'warning'),
    match: match.toJSON(),
  });
});

export const updateMatchSchedule = asyncHandler(async (req: Request, res: Response) => {
  const match = await MatchModel.findById(req.params.id);
  if (!match) {
    throw new ApiError(404, 'Match not found.');
  }
  if (match.status === 'completed' || match.status === 'walkover') {
    throw new ApiError(400, 'Cannot reschedule a completed or walkover match.');
  }

  const { scheduledStart, durationMinutes, venue } = req.body as {
    scheduledStart?: string;
    durationMinutes?: number;
    venue?: string;
  };

  const nextStart = scheduledStart ? new Date(scheduledStart) : match.scheduledStart;
  if (Number.isNaN(nextStart.getTime())) {
    throw new ApiError(400, 'Invalid scheduledStart date/time.');
  }
  const nextDuration = durationMinutes ?? match.durationMinutes ?? 60;
  const nextVenue = venue?.trim() || match.venue;

  const teamIds = [
    match.teamA.team ? String(match.teamA.team) : '',
    match.teamB.team ? String(match.teamB.team) : '',
  ].filter(Boolean);

  const conflicts = await checkTeamScheduleConflicts({
    teamIds,
    scheduledStart: nextStart,
    durationMinutes: nextDuration,
    venue: nextVenue,
    excludeMatchId: String(match._id),
  });
  const blocking = conflicts.filter((c) => c.severity === 'error');
  if (blocking.length > 0) {
    throw new ApiError(409, blocking[0].message, conflicts);
  }

  match.scheduledStart = nextStart;
  match.durationMinutes = nextDuration;
  match.venue = nextVenue;
  await match.save();

  res.status(200).json({
    success: true,
    message: 'Match schedule updated.',
    warnings: conflicts.filter((c) => c.severity === 'warning'),
    match: match.toJSON(),
  });
});

export const updateMatchScore = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, 'Authentication required.');

  const match = await MatchModel.findById(req.params.id);
  if (!match) {
    throw new ApiError(404, 'Match not found.');
  }

  if (match.status === 'completed' || match.status === 'walkover') {
    throw new ApiError(400, 'Cannot modify scores of a completed or walkover match.');
  }

  const { scoreA, scoreB, subScoreA, subScoreB, periodLabel, scoreSummary, status } = req.body as {
    scoreA?: number;
    scoreB?: number;
    subScoreA?: string;
    subScoreB?: string;
    periodLabel?: string;
    scoreSummary?: string;
    status?: 'upcoming' | 'live';
  };

  const wasUpcoming = match.status === 'upcoming';
  validateScoreInput(scoreA, scoreB);
  if (status !== undefined) {
    validateMatchTransition(match.status, status);
    if (status === 'live' && (!match.teamA.team || !match.teamB.team)) {
      throw new ApiError(400, 'Both teams must be assigned before marking a match live.');
    }
    match.status = status;
  }

  if (scoreA !== undefined) match.teamA.score = scoreA;
  if (scoreB !== undefined) match.teamB.score = scoreB;
  if (subScoreA !== undefined) match.teamA.subScore = subScoreA;
  if (subScoreB !== undefined) match.teamB.subScore = subScoreB;
  if (periodLabel !== undefined) match.periodLabel = periodLabel;
  if (scoreSummary !== undefined) match.scoreSummary = scoreSummary;
  match.scorer = req.user._id;

  await match.save();

  const updatedAt = new Date().toISOString();
  const payload = match.toJSON() as unknown as Record<string, unknown>;
  if (wasUpcoming && match.status === 'live') {
    emitMatchLocked({
      matchId: String(match._id),
      code: match.code,
      tournamentId: String(match.tournament),
      status: match.status,
      lockedAt: updatedAt,
    });
  }
  emitScoreUpdated({
    tournamentId: String(match.tournament),
    match: payload,
    updatedAt,
  });

  res.status(200).json({
    success: true,
    message: 'Match score updated successfully.',
    match: payload,
  });
});

export const completeMatch = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, 'Authentication required.');

  const match = await MatchModel.findById(req.params.id);
  if (!match) {
    throw new ApiError(404, 'Match not found.');
  }
  validateMatchTransition(match.status, 'completed');

  const { winnerTeamId, summary, scoreA, scoreB } = req.body as {
    winnerTeamId: string;
    summary?: string;
    scoreA?: number;
    scoreB?: number;
  };
  if (!mongoose.Types.ObjectId.isValid(winnerTeamId)) {
    throw new ApiError(400, 'Invalid winnerTeamId.');
  }

  validateScoreInput(scoreA, scoreB);
  if (scoreA !== undefined) match.teamA.score = scoreA;
  if (scoreB !== undefined) match.teamB.score = scoreB;

  // Validate winner matches recorded scores (if unequal) or require tiebreak note when tied
  const teamAId = match.teamA.team ? String(match.teamA.team) : null;
  const teamBId = match.teamB.team ? String(match.teamB.team) : null;
  if (teamAId && teamBId) {
    const aScore = match.teamA.score;
    const bScore = match.teamB.score;
    if (aScore > bScore && winnerTeamId === teamBId) {
      throw new ApiError(
        400,
        `Winner selection conflicts with recorded score (${match.teamA.name} leads ${aScore}–${bScore}).`
      );
    }
    if (bScore > aScore && winnerTeamId === teamAId) {
      throw new ApiError(
        400,
        `Winner selection conflicts with recorded score (${match.teamB.name} leads ${bScore}–${aScore}).`
      );
    }
    if (aScore === bScore && !summary?.trim()) {
      throw new ApiError(
        400,
        'Scores are tied. Please include a tiebreak note (e.g., Super Over / Penalties) before confirming a winner.'
      );
    }
  }

  const wasUpcoming = match.status === 'upcoming';
  match.scorer = req.user._id;
  const updated = await finalizeMatchAndAdvance(match, winnerTeamId, {
    isWalkover: false,
    summary,
    confirmedBy: req.user._id,
  });

  const [nextMatchDoc, tournamentDoc] = await Promise.all([
    updated.nextMatch ? MatchModel.findById(updated.nextMatch) : Promise.resolve(null),
    TournamentModel.findById(updated.tournament).select('status championTeam'),
  ]);
  const updatedAt = new Date().toISOString();
  if (wasUpcoming) {
    emitMatchLocked({
      matchId: String(updated._id),
      code: updated.code,
      tournamentId: String(updated.tournament),
      status: updated.status,
      lockedAt: updatedAt,
    });
  }
  emitResultConfirmed({
    tournamentId: String(updated.tournament),
    match: updated.toJSON() as unknown as Record<string, unknown>,
    nextMatch: nextMatchDoc ? (nextMatchDoc.toJSON() as unknown as Record<string, unknown>) : null,
    tournamentStatus: tournamentDoc?.status,
    championTeamId: tournamentDoc?.championTeam ? String(tournamentDoc.championTeam) : null,
    corrected: false,
    updatedAt,
  });

  res.status(200).json({
    success: true,
    message: 'Match finalized, winner advanced, and predictions settled.',
    match: updated.toJSON(),
  });
});

export const recordWalkover = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, 'Authentication required.');

  const match = await MatchModel.findById(req.params.id);
  if (!match) {
    throw new ApiError(404, 'Match not found.');
  }
  validateMatchTransition(match.status, 'walkover');

  const { advancingTeamId, reason } = req.body as { advancingTeamId: string; reason?: string };
  if (!mongoose.Types.ObjectId.isValid(advancingTeamId)) {
    throw new ApiError(400, 'Invalid advancingTeamId.');
  }

  const wasUpcoming = match.status === 'upcoming';
  match.scorer = req.user._id;
  const updated = await finalizeMatchAndAdvance(match, advancingTeamId, {
    isWalkover: true,
    summary: reason,
    confirmedBy: req.user._id,
  });

  const [nextMatchDoc, tournamentDoc] = await Promise.all([
    updated.nextMatch ? MatchModel.findById(updated.nextMatch) : Promise.resolve(null),
    TournamentModel.findById(updated.tournament).select('status championTeam'),
  ]);
  const updatedAt = new Date().toISOString();
  if (wasUpcoming) {
    emitMatchLocked({
      matchId: String(updated._id),
      code: updated.code,
      tournamentId: String(updated.tournament),
      status: updated.status,
      lockedAt: updatedAt,
    });
  }
  emitResultConfirmed({
    tournamentId: String(updated.tournament),
    match: updated.toJSON() as unknown as Record<string, unknown>,
    nextMatch: nextMatchDoc ? (nextMatchDoc.toJSON() as unknown as Record<string, unknown>) : null,
    tournamentStatus: tournamentDoc?.status,
    championTeamId: tournamentDoc?.championTeam ? String(tournamentDoc.championTeam) : null,
    corrected: false,
    reason,
    updatedAt,
  });

  res.status(200).json({
    success: true,
    message: 'Walkover recorded and advancing team moved forward.',
    match: updated.toJSON(),
  });
});

export const correctMatch = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, 'Authentication required.');

  const { winnerTeamId, scoreA, scoreB, summary, reason } = req.body as {
    winnerTeamId: string;
    scoreA?: number;
    scoreB?: number;
    summary?: string;
    reason: string;
  };
  if (!mongoose.Types.ObjectId.isValid(winnerTeamId)) {
    throw new ApiError(400, 'Invalid winnerTeamId.');
  }

  const { match, nextMatch, settlement } = await correctMatchResult(req.params.id, req.user._id, {
    winnerTeamId,
    scoreA,
    scoreB,
    summary,
    reason,
  });

  res.status(200).json({
    success: true,
    message: `Match result corrected. ${settlement.updated} prediction(s) recalculated.`,
    match: match.toJSON(),
    nextMatch: nextMatch ? nextMatch.toJSON() : null,
    settlement,
  });
});
