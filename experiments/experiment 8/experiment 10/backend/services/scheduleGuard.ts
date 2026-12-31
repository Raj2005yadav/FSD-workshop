import mongoose from 'mongoose';
import { MatchModel } from '../models/Match';

export interface TimeSlot {
  code?: string;
  tournamentId?: string;
  teamIds: string[];
  teamNames?: Record<string, string>;
  scheduledStart: Date;
  durationMinutes: number;
  venue: string;
}

export interface ScheduleConflict {
  type: 'team_overlap' | 'venue_overlap';
  severity: 'error' | 'warning';
  message: string;
  teamId?: string;
  teamName?: string;
  venue?: string;
  matchCode?: string;
  conflictingMatchCode: string;
  conflictingMatchId?: string;
  conflictingStart: string;
  conflictingEnd: string;
}

/**
 * Returns true if two half-open intervals [startA, startA + durA) and
 * [startB, startB + durB) overlap in time. Back-to-back slots do NOT overlap.
 */
export function hasTimeOverlap(
  startA: Date,
  durationMinutesA: number,
  startB: Date,
  durationMinutesB: number
): boolean {
  const aStart = startA.getTime();
  const aEnd = aStart + Math.max(1, durationMinutesA) * 60_000;
  const bStart = startB.getTime();
  const bEnd = bStart + Math.max(1, durationMinutesB) * 60_000;
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Pure conflict checker for a proposed set of fixtures (e.g., unit tests & dry runs).
 */
export function checkScheduleArrayConflicts(fixtures: TimeSlot[]): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];

  for (let i = 0; i < fixtures.length; i++) {
    const a = fixtures[i];
    for (let j = i + 1; j < fixtures.length; j++) {
      const b = fixtures[j];
      if (!hasTimeOverlap(a.scheduledStart, a.durationMinutes, b.scheduledStart, b.durationMinutes)) {
        continue;
      }

      const bEnd = new Date(b.scheduledStart.getTime() + b.durationMinutes * 60_000);

      // Team overlap check (hard error)
      const sharedTeamIds = a.teamIds.filter((id) => id && b.teamIds.includes(id));
      for (const teamId of sharedTeamIds) {
        const teamName = a.teamNames?.[teamId] || b.teamNames?.[teamId] || teamId;
        conflicts.push({
          type: 'team_overlap',
          severity: 'error',
          teamId,
          teamName,
          matchCode: a.code,
          conflictingMatchCode: b.code || `Fixture #${j + 1}`,
          conflictingStart: b.scheduledStart.toISOString(),
          conflictingEnd: bEnd.toISOString(),
          message: `Team "${teamName}" has overlapping matches (${a.code || `Fixture #${i + 1}`} and ${b.code || `Fixture #${j + 1}`}).`,
        });
      }

      // Venue overlap check (warning when same venue name case-insensitively)
      if (a.venue && b.venue && a.venue.trim().toLowerCase() === b.venue.trim().toLowerCase()) {
        conflicts.push({
          type: 'venue_overlap',
          severity: 'warning',
          venue: a.venue,
          matchCode: a.code,
          conflictingMatchCode: b.code || `Fixture #${j + 1}`,
          conflictingStart: b.scheduledStart.toISOString(),
          conflictingEnd: bEnd.toISOString(),
          message: `Venue "${a.venue}" is double-booked between ${a.code || `Fixture #${i + 1}`} and ${b.code || `Fixture #${j + 1}`}.`,
        });
      }
    }
  }

  return conflicts;
}

export interface DbConflictCheckInput {
  teamIds: string[];
  scheduledStart: Date;
  durationMinutes: number;
  venue: string;
  excludeMatchId?: string;
}

/**
 * Checks MongoDB for overlapping upcoming/live matches involving any of the
 * specified teams or booking the same venue during the same window.
 */
export async function checkTeamScheduleConflicts(
  input: DbConflictCheckInput
): Promise<ScheduleConflict[]> {
  const { teamIds, scheduledStart, durationMinutes, venue, excludeMatchId } = input;
  const validTeamIds = teamIds
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  // Query active matches within a generous +/- 24h window around scheduledStart
  const windowStart = new Date(scheduledStart.getTime() - 24 * 60 * 60_000);
  const windowEnd = new Date(scheduledStart.getTime() + (durationMinutes + 24 * 60) * 60_000);

  const orClauses: Array<Record<string, unknown>> = [];
  if (validTeamIds.length > 0) {
    orClauses.push({ 'teamA.team': { $in: validTeamIds } });
    orClauses.push({ 'teamB.team': { $in: validTeamIds } });
  }
  if (venue.trim()) {
    orClauses.push({ venue: new RegExp(`^${venue.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
  }

  if (orClauses.length === 0) return [];

  const filter: Record<string, unknown> = {
    status: { $in: ['upcoming', 'live'] },
    scheduledStart: { $gte: windowStart, $lte: windowEnd },
    $or: orClauses,
  };

  if (excludeMatchId && mongoose.Types.ObjectId.isValid(excludeMatchId)) {
    filter._id = { $ne: new mongoose.Types.ObjectId(excludeMatchId) };
  }

  const candidates = await MatchModel.find(filter).select(
    'code tournament teamA teamB scheduledStart durationMinutes venue status'
  );

  const conflicts: ScheduleConflict[] = [];
  const requestedSet = new Set(validTeamIds.map((id) => String(id)));

  for (const m of candidates) {
    const existingDuration = m.durationMinutes || 60;
    if (!hasTimeOverlap(scheduledStart, durationMinutes, m.scheduledStart, existingDuration)) {
      continue;
    }

    const endTime = new Date(m.scheduledStart.getTime() + existingDuration * 60_000);
    const sides = [m.teamA, m.teamB];

    for (const side of sides) {
      const sideId = side?.team ? String(side.team) : '';
      if (sideId && requestedSet.has(sideId)) {
        conflicts.push({
          type: 'team_overlap',
          severity: 'error',
          teamId: sideId,
          teamName: side.name,
          conflictingMatchCode: m.code,
          conflictingMatchId: String(m._id),
          conflictingStart: m.scheduledStart.toISOString(),
          conflictingEnd: endTime.toISOString(),
          message: `Team "${side.name}" is already scheduled in match ${m.code} (${m.scheduledStart.toISOString().slice(0, 16).replace('T', ' ')}).`,
        });
      }
    }

    if (
      venue.trim() &&
      m.venue &&
      m.venue.trim().toLowerCase() === venue.trim().toLowerCase()
    ) {
      conflicts.push({
        type: 'venue_overlap',
        severity: 'warning',
        venue: m.venue,
        conflictingMatchCode: m.code,
        conflictingMatchId: String(m._id),
        conflictingStart: m.scheduledStart.toISOString(),
        conflictingEnd: endTime.toISOString(),
        message: `Venue "${m.venue}" is already booked for match ${m.code} at that time.`,
      });
    }
  }

  return conflicts;
}
