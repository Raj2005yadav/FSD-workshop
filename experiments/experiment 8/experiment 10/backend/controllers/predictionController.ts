import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { MatchModel } from '../models/Match';
import { PredictionModel } from '../models/Prediction';
import {
  checkPredictionEligibility,
  computeCurrentStreak,
  queryLeaderboard,
} from '../services/predictionService';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

const RANKING_RULE =
  'Standard competition ranking (ties share rank, e.g. 1, 2, 2, 4): Total Points (desc) → Correct Picks (desc) → Accuracy % on settled picks (desc). Ties are listed alphabetically.';

function resolveChosenTeamName(
  match: { teamA: { team?: mongoose.Types.ObjectId | null; name: string }; teamB: { team?: mongoose.Types.ObjectId | null; name: string } },
  selectedWinnerId: string
): string {
  const sideAId = match.teamA.team ? String(match.teamA.team) : null;
  const sideBId = match.teamB.team ? String(match.teamB.team) : null;

  if (sideAId === selectedWinnerId) return match.teamA.name;
  if (sideBId === selectedWinnerId) return match.teamB.name;
  throw new ApiError(400, 'Selected winner is not a team competing in this match.');
}

/**
 * POST /api/predictions
 * Creates a new prediction strictly before kickoff.
 * Rejects duplicate (fan, match) submissions with 409 Conflict — users should
 * call PATCH /api/predictions/:id to modify an existing pick before kickoff.
 */
export const placePrediction = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, 'Authentication required.');

  const { matchId, selectedWinnerId } = req.body as {
    matchId: string;
    selectedWinnerId: string;
  };

  if (
    !mongoose.Types.ObjectId.isValid(matchId) ||
    !mongoose.Types.ObjectId.isValid(selectedWinnerId)
  ) {
    throw new ApiError(400, 'Invalid matchId or selectedWinnerId.');
  }

  const match = await MatchModel.findById(matchId);
  if (!match) {
    throw new ApiError(404, 'Match not found.');
  }

  const eligibility = checkPredictionEligibility(
    {
      status: match.status,
      scheduledStart: match.scheduledStart,
      teamAId: match.teamA.team ? String(match.teamA.team) : null,
      teamBId: match.teamB.team ? String(match.teamB.team) : null,
    },
    new Date()
  );
  if (!eligibility.allowed) {
    throw new ApiError(409, eligibility.reason || 'Predictions are closed for this match.');
  }

  const existing = await PredictionModel.findOne({ fan: req.user._id, match: match._id });
  if (existing) {
    throw new ApiError(
      409,
      'You already have a prediction for this match. Update your existing pick before kickoff.'
    );
  }

  const chosenName = resolveChosenTeamName(match, selectedWinnerId);

  try {
    const prediction = await PredictionModel.create({
      fan: req.user._id,
      match: match._id,
      tournament: match.tournament,
      selectedWinner: new mongoose.Types.ObjectId(selectedWinnerId),
      selectedWinnerName: chosenName,
      outcome: 'pending',
      points: 0,
    });

    res.status(201).json({
      success: true,
      message: `Prediction locked in for ${chosenName}. You can update it until kickoff.`,
      prediction: prediction.toJSON(),
    });
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      throw new ApiError(
        409,
        'You already have a prediction for this match. Update your existing pick before kickoff.'
      );
    }
    throw err;
  }
});

/**
 * PATCH /api/predictions/:id
 * Allows the prediction owner to change their pick strictly before match start.
 */
export const updatePrediction = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, 'Authentication required.');

  const { selectedWinnerId } = req.body as { selectedWinnerId: string };
  if (!mongoose.Types.ObjectId.isValid(selectedWinnerId)) {
    throw new ApiError(400, 'Invalid selectedWinnerId.');
  }

  const prediction = await PredictionModel.findById(req.params.id);
  if (!prediction) {
    throw new ApiError(404, 'Prediction not found.');
  }

  if (String(prediction.fan) !== String(req.user._id)) {
    throw new ApiError(403, 'You can only update your own predictions.');
  }

  if (prediction.outcome !== 'pending') {
    throw new ApiError(409, 'This prediction has already been settled and cannot be changed.');
  }

  const match = await MatchModel.findById(prediction.match);
  if (!match) {
    throw new ApiError(404, 'Associated match not found.');
  }

  const eligibility = checkPredictionEligibility(
    {
      status: match.status,
      scheduledStart: match.scheduledStart,
      teamAId: match.teamA.team ? String(match.teamA.team) : null,
      teamBId: match.teamB.team ? String(match.teamB.team) : null,
    },
    new Date()
  );
  if (!eligibility.allowed) {
    throw new ApiError(409, eligibility.reason || 'Predictions are locked for this match.');
  }

  const chosenName = resolveChosenTeamName(match, selectedWinnerId);
  prediction.selectedWinner = new mongoose.Types.ObjectId(selectedWinnerId);
  prediction.selectedWinnerName = chosenName;
  await prediction.save();

  res.status(200).json({
    success: true,
    message: `Prediction updated to ${chosenName}.`,
    prediction: prediction.toJSON(),
  });
});

/**
 * GET /api/predictions/match/:matchId/summary
 * Privacy-first summary endpoint:
 *  - BEFORE kickoff/lock: hides all team pick breakdowns and individual picks.
 *  - AFTER kickoff/lock: reveals aggregate vote counts only (never user lists).
 */
export const getMatchPredictionSummary = asyncHandler(async (req: Request, res: Response) => {
  const match = await MatchModel.findById(req.params.matchId);
  if (!match) {
    throw new ApiError(404, 'Match not found.');
  }

  const eligibility = checkPredictionEligibility(
    {
      status: match.status,
      scheduledStart: match.scheduledStart,
      teamAId: match.teamA.team ? String(match.teamA.team) : null,
      teamBId: match.teamB.team ? String(match.teamB.team) : null,
    },
    new Date()
  );

  const isLocked = !eligibility.allowed;
  const totalPredictions = await PredictionModel.countDocuments({ match: match._id });

  if (!isLocked) {
    res.status(200).json({
      success: true,
      matchId: String(match._id),
      locked: false,
      totalPredictions,
      breakdownHidden: true,
      message: 'Individual and team prediction splits stay hidden until kickoff to ensure fair play.',
    });
    return;
  }

  const counts = await PredictionModel.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
    { $match: { match: match._id } },
    { $group: { _id: '$selectedWinner', count: { $sum: 1 } } },
  ]);

  const countMap = new Map<string, number>();
  for (const row of counts) {
    countMap.set(String(row._id), row.count);
  }

  const teamAId = match.teamA.team ? String(match.teamA.team) : null;
  const teamBId = match.teamB.team ? String(match.teamB.team) : null;

  res.status(200).json({
    success: true,
    matchId: String(match._id),
    locked: true,
    totalPredictions,
    breakdownHidden: false,
    teamACount: teamAId ? (countMap.get(teamAId) ?? 0) : 0,
    teamBCount: teamBId ? (countMap.get(teamBId) ?? 0) : 0,
  });
});

export const getMyPredictions = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, 'Authentication required.');

  const predictions = await PredictionModel.find({ fan: req.user._id })
    .populate('match', 'code sport round status teamA teamB scheduledStart predictionPoints winner resultVersion')
    .populate('tournament', 'name code')
    .sort({ createdAt: -1 });

  const totalPoints = predictions.reduce((sum, p) => sum + p.points, 0);
  const settled = predictions.filter((p) => p.outcome !== 'pending');
  const pending = predictions.filter((p) => p.outcome === 'pending');
  const won = predictions.filter((p) => p.outcome === 'won');

  const settledNewestFirst = [...settled]
    .sort((a, b) => {
      const aTime = a.settledAt ? new Date(a.settledAt).getTime() : 0;
      const bTime = b.settledAt ? new Date(b.settledAt).getTime() : 0;
      return bTime - aTime;
    })
    .map((p) => p.outcome as 'won' | 'lost');

  res.status(200).json({
    success: true,
    summary: {
      totalPoints,
      predictionsMade: predictions.length,
      settledPicks: settled.length,
      pendingPicks: pending.length,
      correctPicks: won.length,
      accuracy: settled.length > 0 ? Math.round((won.length / settled.length) * 100) : 0,
      streak: computeCurrentStreak(settledNewestFirst),
    },
    predictions: predictions.map((p) => p.toJSON()),
  });
});

export const getLeaderboard = asyncHandler(async (_req: Request, res: Response) => {
  const leaderboard = await queryLeaderboard();

  res.status(200).json({
    success: true,
    count: leaderboard.length,
    rankingRule: RANKING_RULE,
    leaderboard,
  });
});
