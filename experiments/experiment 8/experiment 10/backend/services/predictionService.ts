import mongoose, { type Types } from 'mongoose';
import type { IMatch } from '../models/Match';
import { PredictionModel } from '../models/Prediction';
import {
  emitLeaderboardUpdated,
  emitPredictionSettledToUser,
} from '../realtime/socketServer';

export interface PredictionEligibilityInput {
  status: string;
  scheduledStart: Date;
  teamAId: string | null;
  teamBId: string | null;
}

export interface PredictionEligibilityResult {
  allowed: boolean;
  reason?: string;
  code?: 'MATCH_STARTED' | 'MATCH_FINISHED' | 'MATCH_CANCELLED' | 'TEAMS_TBD' | 'DEADLINE_PASSED';
}

export interface LeaderboardAggregateRow {
  userId: string;
  name: string;
  rollNo: string;
  branch: string;
  section: string;
  favoriteSport: string;
  points: number;
  predictionsMade: number;
  settledPicks: number;
  pendingPicks: number;
  correctPicks: number;
  accuracy: number;
  streak: number;
  rank: number;
  isTied: boolean;
}

/**
 * Pure server-side eligibility & deadline validator.
 * Locks automatically if match status is not 'upcoming' OR if server clock
 * has reached/passed match.scheduledStart.
 */
export function checkPredictionEligibility(
  match: PredictionEligibilityInput,
  now: Date = new Date()
): PredictionEligibilityResult {
  if (match.status === 'live') {
    return {
      allowed: false,
      code: 'MATCH_STARTED',
      reason: 'Predictions are locked because this match has already started.',
    };
  }
  if (match.status === 'completed' || match.status === 'walkover') {
    return {
      allowed: false,
      code: 'MATCH_FINISHED',
      reason: 'Predictions are closed for completed or walkover matches.',
    };
  }
  if (match.status !== 'upcoming') {
    return {
      allowed: false,
      code: 'MATCH_CANCELLED',
      reason: `Predictions are not eligible for a "${match.status}" match.`,
    };
  }
  if (!match.teamAId || !match.teamBId) {
    return {
      allowed: false,
      code: 'TEAMS_TBD',
      reason: 'Predictions open once both competing teams are confirmed.',
    };
  }
  const startMs = new Date(match.scheduledStart).getTime();
  if (!Number.isNaN(startMs) && now.getTime() >= startMs) {
    return {
      allowed: false,
      code: 'DEADLINE_PASSED',
      reason: 'The prediction deadline has passed (scheduled kickoff time reached).',
    };
  }
  return { allowed: true };
}

/**
 * Pure idempotent settlement evaluator for a single prediction.
 * Comparing current outcome/points/settledWinner ensures repeating the same
 * settlement awards points exactly ONCE, while correcting a winner safely
 * recalculates both newly winning and newly losing picks.
 */
export function evaluatePredictionSettlement(
  prediction: {
    selectedWinnerId: string;
    outcome: 'pending' | 'won' | 'lost';
    points: number;
    settledWinnerId?: string | null;
  },
  officialWinnerId: string,
  predictionPoints: number
): { outcome: 'won' | 'lost'; points: number; changed: boolean } {
  const isWinner = prediction.selectedWinnerId === officialWinnerId;
  const nextOutcome: 'won' | 'lost' = isWinner ? 'won' : 'lost';
  const nextPoints = isWinner ? Math.max(0, predictionPoints) : 0;

  const changed =
    prediction.outcome !== nextOutcome ||
    prediction.points !== nextPoints ||
    (prediction.settledWinnerId ?? null) !== officialWinnerId;

  return { outcome: nextOutcome, points: nextPoints, changed };
}

/**
 * Computes the current winning streak from settled outcomes ordered newest -> oldest.
 */
export function computeCurrentStreak(settledOutcomesNewestFirst: Array<'won' | 'lost'>): number {
  let streak = 0;
  for (const outcome of settledOutcomesNewestFirst) {
    if (outcome === 'won') streak++;
    else break;
  }
  return streak;
}

/**
 * Standard competition ranking ("1, 2, 2, 4" tie handling):
 *  1. Total points (descending)
 *  2. Correct picks count (descending)
 *  3. Accuracy % on settled picks (descending)
 * Entries matching on (points, correctPicks, accuracy) share the exact same rank.
 * Ties are ordered alphabetically by name for deterministic display.
 */
export function rankLeaderboardEntries(
  rows: Array<Omit<LeaderboardAggregateRow, 'rank' | 'isTied'>>
): LeaderboardAggregateRow[] {
  const sorted = [...rows].sort(
    (a, b) =>
      b.points - a.points ||
      b.correctPicks - a.correctPicks ||
      b.accuracy - a.accuracy ||
      a.name.localeCompare(b.name)
  );

  const keyOf = (r: Omit<LeaderboardAggregateRow, 'rank' | 'isTied'>) =>
    `${r.points}::${r.correctPicks}::${r.accuracy}`;

  const counts = new Map<string, number>();
  for (const r of sorted) {
    const k = keyOf(r);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }

  let currentRank = 1;
  return sorted.map((row, idx) => {
    if (idx > 0 && keyOf(row) !== keyOf(sorted[idx - 1])) {
      currentRank = idx + 1;
    }
    return {
      ...row,
      rank: currentRank,
      isTied: (counts.get(keyOf(row)) ?? 1) > 1,
    };
  });
}

/**
 * Idempotently settles (or recalculates on official result correction) all
 * predictions linked to a match. Notifies each affected fan strictly on their
 * private Socket.io room ('user:<fanId>') and signals leaderboard refresh.
 */
export async function settlePredictionsForMatch(
  match: IMatch,
  officialWinnerId: Types.ObjectId | string,
  options: { corrected?: boolean; resultVersion?: number } = {}
): Promise<{ total: number; updated: number; wonCount: number; lostCount: number }> {
  const winnerStr = String(officialWinnerId);
  const winnerObjId = new mongoose.Types.ObjectId(winnerStr);
  const predictions = await PredictionModel.find({ match: match._id });
  const now = new Date();
  const nextVersion = options.resultVersion ?? match.resultVersion ?? 1;

  let updated = 0;
  let wonCount = 0;
  let lostCount = 0;

  for (const pred of predictions) {
    const evalRes = evaluatePredictionSettlement(
      {
        selectedWinnerId: String(pred.selectedWinner),
        outcome: pred.outcome,
        points: pred.points,
        settledWinnerId: pred.settledWinner ? String(pred.settledWinner) : null,
      },
      winnerStr,
      match.predictionPoints
    );

    if (evalRes.outcome === 'won') wonCount++;
    else lostCount++;

    if (!evalRes.changed) continue;

    pred.outcome = evalRes.outcome;
    pred.points = evalRes.points;
    pred.settledWinner = winnerObjId;
    pred.settledAt = now;
    pred.settlementVersion = nextVersion;
    await pred.save();
    updated++;

    emitPredictionSettledToUser(String(pred.fan), {
      predictionId: String(pred._id),
      matchId: String(match._id),
      matchCode: match.code,
      outcome: evalRes.outcome,
      points: evalRes.points,
      corrected: Boolean(options.corrected),
      updatedAt: now.toISOString(),
    });
  }

  if (updated > 0) {
    emitLeaderboardUpdated({
      updatedAt: now.toISOString(),
      reason: options.corrected ? 'result_corrected' : 'match_settled',
    });
  }

  return { total: predictions.length, updated, wonCount, lostCount };
}

/**
 * MongoDB aggregation pipeline computing authoritative fan leaderboard rankings.
 * Never returns sensitive fields (no passwordHash, no email, no tokens).
 */
export async function queryLeaderboard(): Promise<LeaderboardAggregateRow[]> {
  const [aggRows, settledHistory] = await Promise.all([
    PredictionModel.aggregate([
      {
        $group: {
          _id: '$fan',
          points: { $sum: '$points' },
          predictionsMade: { $sum: 1 },
          settledPicks: {
            $sum: { $cond: [{ $ne: ['$outcome', 'pending'] }, 1, 0] },
          },
          pendingPicks: {
            $sum: { $cond: [{ $eq: ['$outcome', 'pending'] }, 1, 0] },
          },
          correctPicks: {
            $sum: { $cond: [{ $eq: ['$outcome', 'won'] }, 1, 0] },
          },
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user',
        },
      },
      { $unwind: '$user' },
      {
        $project: {
          _id: 0,
          userId: { $toString: '$_id' },
          name: '$user.name',
          rollNo: '$user.rollNo',
          branch: '$user.branch',
          section: '$user.section',
          favoriteSport: '$user.favoriteSport',
          points: 1,
          predictionsMade: 1,
          settledPicks: 1,
          pendingPicks: 1,
          correctPicks: 1,
          accuracy: {
            $cond: [
              { $gt: ['$settledPicks', 0] },
              {
                $round: [
                  { $multiply: [{ $divide: ['$correctPicks', '$settledPicks'] }, 100] },
                  0,
                ],
              },
              0,
            ],
          },
        },
      },
    ]),
    PredictionModel.find({ outcome: { $in: ['won', 'lost'] } })
      .sort({ settledAt: -1, updatedAt: -1 })
      .select('fan outcome')
      .lean(),
  ]);

  // Build newest-first outcome history per fan for streak calculation
  const outcomesByFan = new Map<string, Array<'won' | 'lost'>>();
  for (const row of settledHistory) {
    const fanId = String(row.fan);
    if (!outcomesByFan.has(fanId)) outcomesByFan.set(fanId, []);
    outcomesByFan.get(fanId)!.push(row.outcome as 'won' | 'lost');
  }

  const enriched = aggRows.map((row) => ({
    ...(row as Omit<LeaderboardAggregateRow, 'rank' | 'isTied' | 'streak'>),
    streak: computeCurrentStreak(outcomesByFan.get(String(row.userId)) ?? []),
  }));

  return rankLeaderboardEntries(enriched);
}
