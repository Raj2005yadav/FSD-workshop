import mongoose, { type Types } from 'mongoose';
import { MatchModel, type IMatch } from '../models/Match';
import { TeamModel } from '../models/Team';
import { TournamentModel, type ITournament } from '../models/Tournament';
import { emitBracketUpdated, emitResultConfirmed } from '../realtime/socketServer';
import { ApiError } from '../utils/ApiError';
import { settlePredictionsForMatch } from './predictionService';
import { checkScheduleArrayConflicts, type ScheduleConflict } from './scheduleGuard';

export interface SeedTeamInput {
  id: string;
  name: string;
  shortName: string;
  seed?: number;
}

export interface PlannedSide {
  teamId: string | null;
  name: string;
  shortName: string;
}

export interface PlannedBye {
  teamId: string;
  name: string;
  shortName: string;
  seed: number;
  round: string;
  targetMatchCode: string;
}

export interface PlannedMatch {
  code: string;
  round: string;
  roundNumber: number;
  bracketSlot: number;
  teamA: PlannedSide;
  teamB: PlannedSide;
  nextMatchCode: string | null;
  nextMatchSide: 'teamA' | 'teamB' | null;
  scheduledStart: Date;
  durationMinutes: number;
  venue: string;
}

export interface BracketPlan {
  format: 'Knockout' | 'Round-Robin';
  teamCount: number;
  bracketSize: number;
  totalRounds: number;
  byeCount: number;
  byes: PlannedBye[];
  matches: PlannedMatch[];
  conflicts: ScheduleConflict[];
}

export interface GeneratePlanOptions {
  startDate: Date;
  matchDurationMinutes?: number;
  breakMinutes?: number;
  venue: string;
  codePrefix?: string;
}

export interface RoundRobinStandingRow {
  teamId: string;
  name: string;
  shortName: string;
  department: string;
  status: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  diff: number;
  points: number;
}

const VALID_TRANSITIONS: Record<string, string[]> = {
  upcoming: ['upcoming', 'live', 'completed', 'walkover'],
  live: ['live', 'completed', 'walkover'],
  completed: [],
  walkover: [],
};

// ---------------- Pure Algorithms (Zero DB Dependency) ----------------

export function nextPowerOfTwo(n: number): number {
  if (n <= 1) return 1;
  let power = 1;
  while (power < n) power *= 2;
  return power;
}

export function getKnockoutRoundName(teamsInRound: number): string {
  if (teamsInRound <= 2) return 'Final';
  if (teamsInRound <= 4) return 'Semifinal';
  if (teamsInRound <= 8) return 'Quarterfinal';
  if (teamsInRound <= 16) return 'Round of 16';
  if (teamsInRound <= 32) return 'Round of 32';
  return `Round of ${teamsInRound}`;
}

function getRoundPrefix(roundName: string): string {
  switch (roundName) {
    case 'Final':
      return 'F';
    case 'Semifinal':
      return 'SF';
    case 'Quarterfinal':
      return 'QF';
    case 'Round of 16':
      return 'R16';
    case 'Round of 32':
      return 'R32';
    case 'Group Stage':
      return 'RR';
    default:
      return roundName.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'M';
  }
}

/**
 * Generates standard tournament bracket seed ordering so top seeds are spread
 * across opposite halves and bye slots are paired strictly with top seeds.
 * Example: 2 -> [1,2]; 4 -> [1,4,2,3]; 8 -> [1,8,4,5,2,7,3,6].
 */
export function buildSeededSlotOrder(bracketSize: number): number[] {
  let order = [1, 2];
  while (order.length < bracketSize) {
    const nextSize = order.length * 2;
    const expanded: number[] = [];
    for (const seed of order) {
      expanded.push(seed, nextSize + 1 - seed);
    }
    order = expanded;
  }
  return order;
}

function validateTeamsInput(teams: SeedTeamInput[]): SeedTeamInput[] {
  if (!Array.isArray(teams) || teams.length < 2) {
    throw new ApiError(400, 'At least 2 approved teams are required to generate fixtures.');
  }

  const seenIds = new Set<string>();
  const seenNames = new Set<string>();

  for (const team of teams) {
    if (!team.id || !team.name?.trim()) {
      throw new ApiError(400, 'Every team must have a valid id and name.');
    }
    if (seenIds.has(team.id)) {
      throw new ApiError(400, `Duplicate team detected in bracket input: ${team.name}.`);
    }
    const lowerName = team.name.trim().toLowerCase();
    if (seenNames.has(lowerName)) {
      throw new ApiError(400, `Duplicate team name detected in bracket input: ${team.name}.`);
    }
    seenIds.add(team.id);
    seenNames.add(lowerName);
  }

  // Deterministic seed order: explicit seed ascending, then alphabetical name
  return [...teams].sort((a, b) => {
    const sa = a.seed ?? Number.MAX_SAFE_INTEGER;
    const sb = b.seed ?? Number.MAX_SAFE_INTEGER;
    if (sa !== sb) return sa - sb;
    return a.name.localeCompare(b.name);
  });
}

function tbdSide(): PlannedSide {
  return { teamId: null, name: 'TBD', shortName: 'TBD' };
}

function teamToSide(team: SeedTeamInput): PlannedSide {
  return {
    teamId: team.id,
    name: team.name.trim(),
    shortName: (team.shortName || team.name.slice(0, 3)).trim().toUpperCase().slice(0, 4),
  };
}

/**
 * Pure single-elimination knockout bracket planner.
 * CRITICAL RULE: Byes advance top seeds directly into their Round 2 match slot
 * without creating any fake played Match document. Every n-team knockout
 * tournament produces EXACTLY (n - 1) playable fixtures.
 */
export function generateKnockoutPlan(
  rawTeams: SeedTeamInput[],
  options: GeneratePlanOptions
): BracketPlan {
  const teams = validateTeamsInput(rawTeams);
  const n = teams.length;
  const bracketSize = nextPowerOfTwo(n);
  const totalRounds = Math.log2(bracketSize);
  const byeCount = bracketSize - n;
  const durationMinutes = Math.max(15, options.matchDurationMinutes ?? 60);
  const breakMinutes = Math.max(0, options.breakMinutes ?? 15);
  const slotStepMs = (durationMinutes + breakMinutes) * 60_000;
  const baseStart = Number.isNaN(options.startDate.getTime()) ? new Date() : options.startDate;

  // Map 1-based seed number -> team (null for bye slots > n)
  const seedOrder = buildSeededSlotOrder(bracketSize);
  const slotTeams: Array<(SeedTeamInput & { assignedSeed: number }) | null> = seedOrder.map(
    (seedNum) => {
      if (seedNum > n) return null;
      const t = teams[seedNum - 1];
      return { ...t, assignedSeed: seedNum };
    }
  );

  // Build tree nodes per round (r = 1 .. totalRounds)
  interface TreeNode {
    roundNumber: number;
    roundName: string;
    treeIndex: number; // 0-based position in full binary tree round
    teamsInRound: number;
    sourceA: { kind: 'team'; team: SeedTeamInput & { assignedSeed: number } } | { kind: 'bye' } | { kind: 'match'; ref: TreeNode };
    sourceB: { kind: 'team'; team: SeedTeamInput & { assignedSeed: number } } | { kind: 'bye' } | { kind: 'match'; ref: TreeNode };
    resolvedSide?: PlannedSide; // populated if this node is a bye pass-through
    isPlayable: boolean;
    code?: string;
    bracketSlot?: number;
    nextMatchCode?: string | null;
    nextMatchSide?: 'teamA' | 'teamB' | null;
  }

  const rounds: TreeNode[][] = [];

  // Round 1
  const r1TeamsInRound = bracketSize;
  const r1Name = getKnockoutRoundName(r1TeamsInRound);
  const r1Nodes: TreeNode[] = [];
  for (let i = 0; i < bracketSize / 2; i++) {
    const a = slotTeams[i * 2];
    const b = slotTeams[i * 2 + 1];
    if (!a && !b) {
      throw new ApiError(500, 'Invalid bracket seeding produced a bye-vs-bye pairing.');
    }
    const isByePair = !a || !b;
    r1Nodes.push({
      roundNumber: 1,
      roundName: r1Name,
      treeIndex: i,
      teamsInRound: r1TeamsInRound,
      sourceA: a ? { kind: 'team', team: a } : { kind: 'bye' },
      sourceB: b ? { kind: 'team', team: b } : { kind: 'bye' },
      resolvedSide: isByePair ? teamToSide((a ?? b)!) : undefined,
      isPlayable: !isByePair,
    });
  }
  rounds.push(r1Nodes);

  // Subsequent rounds
  for (let r = 2; r <= totalRounds; r++) {
    const prev = rounds[r - 2];
    const teamsInRound = bracketSize / Math.pow(2, r - 1);
    const roundName = getKnockoutRoundName(teamsInRound);
    const nodes: TreeNode[] = [];
    for (let i = 0; i < prev.length / 2; i++) {
      nodes.push({
        roundNumber: r,
        roundName,
        treeIndex: i,
        teamsInRound,
        sourceA: { kind: 'match', ref: prev[i * 2] },
        sourceB: { kind: 'match', ref: prev[i * 2 + 1] },
        isPlayable: true,
      });
    }
    rounds.push(nodes);
  }

  // Assign match codes and sequential bracketSlot only to playable matches
  for (const roundNodes of rounds) {
    let slotCounter = 1;
    const prefix = getRoundPrefix(roundNodes[0].roundName);
    for (const node of roundNodes) {
      if (!node.isPlayable) continue;
      node.bracketSlot = slotCounter;
      node.code = `${options.codePrefix ? `${options.codePrefix}-` : ''}${prefix}-${String(slotCounter).padStart(2, '0')}`;
      slotCounter++;
    }
  }

  // Wire nextMatchCode / nextMatchSide for playable matches
  for (let r = 0; r < rounds.length - 1; r++) {
    const curr = rounds[r];
    const next = rounds[r + 1];
    for (let i = 0; i < curr.length; i++) {
      const node = curr[i];
      if (!node.isPlayable) continue;
      const parent = next[Math.floor(i / 2)];
      node.nextMatchCode = parent.code ?? null;
      node.nextMatchSide = i % 2 === 0 ? 'teamA' : 'teamB';
    }
  }

  // Record explicit byes (round 1 single-team pass-throughs)
  const byes: PlannedBye[] = [];
  if (rounds.length >= 2) {
    for (let i = 0; i < rounds[0].length; i++) {
      const r1Node = rounds[0][i];
      if (!r1Node.isPlayable && r1Node.resolvedSide?.teamId) {
        const byeTeam =
          r1Node.sourceA.kind === 'team'
            ? r1Node.sourceA.team
            : r1Node.sourceB.kind === 'team'
              ? r1Node.sourceB.team
              : null;
        const parent = rounds[1][Math.floor(i / 2)];
        if (byeTeam && parent?.code) {
          byes.push({
            teamId: byeTeam.id,
            name: byeTeam.name,
            shortName: r1Node.resolvedSide.shortName,
            seed: byeTeam.assignedSeed,
            round: rounds[0][0].roundName,
            targetMatchCode: parent.code,
          });
        }
      }
    }
  }

  // Flatten playable matches in chronological round-by-round order
  const matches: PlannedMatch[] = [];
  let matchIndex = 0;

  for (const roundNodes of rounds) {
    for (const node of roundNodes) {
      if (!node.isPlayable || !node.code || !node.bracketSlot) continue;

      const resolveSide = (source: TreeNode['sourceA']): PlannedSide => {
        if (source.kind === 'team') return teamToSide(source.team);
        if (source.kind === 'match') {
          if (!source.ref.isPlayable && source.ref.resolvedSide) {
            return source.ref.resolvedSide;
          }
          return tbdSide();
        }
        return tbdSide();
      };

      const teamA = resolveSide(node.sourceA);
      const teamB = resolveSide(node.sourceB);
      if (teamA.teamId && teamB.teamId && teamA.teamId === teamB.teamId) {
        throw new ApiError(500, `Self-match detected while generating ${node.code}.`);
      }

      matches.push({
        code: node.code,
        round: node.roundName,
        roundNumber: node.roundNumber,
        bracketSlot: node.bracketSlot,
        teamA,
        teamB,
        nextMatchCode: node.nextMatchCode ?? null,
        nextMatchSide: node.nextMatchSide ?? null,
        scheduledStart: new Date(baseStart.getTime() + matchIndex * slotStepMs),
        durationMinutes,
        venue: options.venue.trim(),
      });
      matchIndex++;
    }
  }

  const conflicts = checkScheduleArrayConflicts(
    matches.map((m) => ({
      code: m.code,
      teamIds: [m.teamA.teamId, m.teamB.teamId].filter(Boolean) as string[],
      teamNames: {
        ...(m.teamA.teamId ? { [m.teamA.teamId]: m.teamA.name } : {}),
        ...(m.teamB.teamId ? { [m.teamB.teamId]: m.teamB.name } : {}),
      },
      scheduledStart: m.scheduledStart,
      durationMinutes: m.durationMinutes,
      venue: m.venue,
    }))
  );

  return {
    format: 'Knockout',
    teamCount: n,
    bracketSize,
    totalRounds,
    byeCount,
    byes,
    matches,
    conflicts,
  };
}

/**
 * Pure circle-method Round-Robin generator.
 * Guarantees exactly n*(n-1)/2 unique pairings, zero self-matches,
 * zero duplicate pairings, and no team scheduled twice in the same round.
 * Odd team counts use an internal dummy BYE slot (no fake match emitted).
 */
export function generateRoundRobinPlan(
  rawTeams: SeedTeamInput[],
  options: GeneratePlanOptions
): BracketPlan {
  const teams = validateTeamsInput(rawTeams);
  const n = teams.length;
  const durationMinutes = Math.max(15, options.matchDurationMinutes ?? 60);
  const breakMinutes = Math.max(0, options.breakMinutes ?? 15);
  const slotStepMs = (durationMinutes + breakMinutes) * 60_000;
  const baseStart = Number.isNaN(options.startDate.getTime()) ? new Date() : options.startDate;

  const isOdd = n % 2 === 1;
  const rotation: Array<SeedTeamInput | null> = isOdd ? [...teams, null] : [...teams];
  const m = rotation.length;
  const totalRounds = m - 1;
  const matchesPerRound = m / 2;

  const seenPairs = new Set<string>();
  const matches: PlannedMatch[] = [];
  const byes: PlannedBye[] = [];
  let slotIndex = 0;

  for (let round = 1; round <= totalRounds; round++) {
    let roundSlot = 1;
    const roundName = `Round ${round}`;

    for (let i = 0; i < matchesPerRound; i++) {
      const a = rotation[i];
      const b = rotation[m - 1 - i];

      if (!a || !b) {
        const resting = a ?? b;
        if (resting) {
          byes.push({
            teamId: resting.id,
            name: resting.name,
            shortName: (resting.shortName || resting.name.slice(0, 3)).toUpperCase().slice(0, 4),
            seed: teams.findIndex((t) => t.id === resting.id) + 1,
            round: roundName,
            targetMatchCode: `BYE-R${round}`,
          });
        }
        continue;
      }

      if (a.id === b.id) {
        throw new ApiError(500, 'Self-match detected in round-robin scheduler.');
      }

      const pairKey = [a.id, b.id].sort().join('::');
      if (seenPairs.has(pairKey)) {
        throw new ApiError(500, 'Duplicate pairing detected in round-robin scheduler.');
      }
      seenPairs.add(pairKey);

      const code = `${options.codePrefix ? `${options.codePrefix}-` : ''}R${round}-${String(roundSlot).padStart(2, '0')}`;
      matches.push({
        code,
        round: roundName,
        roundNumber: round,
        bracketSlot: roundSlot,
        teamA: teamToSide(a),
        teamB: teamToSide(b),
        nextMatchCode: null,
        nextMatchSide: null,
        scheduledStart: new Date(baseStart.getTime() + slotIndex * slotStepMs),
        durationMinutes,
        venue: options.venue.trim(),
      });
      roundSlot++;
      slotIndex++;
    }

    // Rotate all except index 0 clockwise
    const fixed = rotation[0];
    const tail = rotation.slice(1);
    const last = tail.pop()!;
    tail.unshift(last);
    rotation.splice(0, rotation.length, fixed, ...tail);
  }

  const conflicts = checkScheduleArrayConflicts(
    matches.map((mItem) => ({
      code: mItem.code,
      teamIds: [mItem.teamA.teamId, mItem.teamB.teamId].filter(Boolean) as string[],
      teamNames: {
        ...(mItem.teamA.teamId ? { [mItem.teamA.teamId]: mItem.teamA.name } : {}),
        ...(mItem.teamB.teamId ? { [mItem.teamB.teamId]: mItem.teamB.name } : {}),
      },
      scheduledStart: mItem.scheduledStart,
      durationMinutes: mItem.durationMinutes,
      venue: mItem.venue,
    }))
  );

  return {
    format: 'Round-Robin',
    teamCount: n,
    bracketSize: n,
    totalRounds,
    byeCount: isOdd ? 1 : 0,
    byes,
    matches,
    conflicts,
  };
}

// ---------------- Match Transition & Score Validation ----------------

export function validateMatchTransition(currentStatus: string, nextStatus: string): void {
  const allowed = VALID_TRANSITIONS[currentStatus] ?? [];
  if (!allowed.includes(nextStatus)) {
    throw new ApiError(
      400,
      `Invalid match transition: cannot move a "${currentStatus}" match to "${nextStatus}".`
    );
  }
}

export function validateScoreInput(scoreA?: number, scoreB?: number): void {
  if (scoreA !== undefined && (!Number.isFinite(scoreA) || scoreA < 0)) {
    throw new ApiError(400, 'Score for Team A must be a non-negative number.');
  }
  if (scoreB !== undefined && (!Number.isFinite(scoreB) || scoreB < 0)) {
    throw new ApiError(400, 'Score for Team B must be a non-negative number.');
  }
}

export function computeRoundRobinStandings(
  teams: Array<{
    id: string;
    name: string;
    shortName: string;
    department: string;
    status: string;
  }>,
  matches: Array<{
    status: string;
    winnerTeamId: string | null;
    teamA: { teamId: string | null; score: number };
    teamB: { teamId: string | null; score: number };
  }>
): RoundRobinStandingRow[] {
  const table = new Map<string, RoundRobinStandingRow>();

  for (const t of teams) {
    if (t.status === 'rejected' || t.status === 'pending') continue;
    table.set(t.id, {
      teamId: t.id,
      name: t.name,
      shortName: t.shortName,
      department: t.department,
      status: t.status,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      diff: 0,
      points: 0,
    });
  }

  for (const m of matches) {
    if (m.status !== 'completed' && m.status !== 'walkover') continue;
    const idA = m.teamA.teamId;
    const idB = m.teamB.teamId;
    const rowA = idA ? table.get(idA) : undefined;
    const rowB = idB ? table.get(idB) : undefined;

    if (rowA) {
      rowA.played += 1;
      rowA.pointsFor += m.teamA.score || 0;
      rowA.pointsAgainst += m.teamB.score || 0;
    }
    if (rowB) {
      rowB.played += 1;
      rowB.pointsFor += m.teamB.score || 0;
      rowB.pointsAgainst += m.teamA.score || 0;
    }

    if (m.winnerTeamId && m.winnerTeamId === idA) {
      if (rowA) {
        rowA.wins += 1;
        rowA.points += 3;
      }
      if (rowB) rowB.losses += 1;
    } else if (m.winnerTeamId && m.winnerTeamId === idB) {
      if (rowB) {
        rowB.wins += 1;
        rowB.points += 3;
      }
      if (rowA) rowA.losses += 1;
    } else if (m.status === 'completed') {
      if (rowA) {
        rowA.draws += 1;
        rowA.points += 1;
      }
      if (rowB) {
        rowB.draws += 1;
        rowB.points += 1;
      }
    }
  }

  return Array.from(table.values())
    .map((row) => ({ ...row, diff: row.pointsFor - row.pointsAgainst }))
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.wins - a.wins ||
        b.diff - a.diff ||
        b.pointsFor - a.pointsFor ||
        a.name.localeCompare(b.name)
    );
}

// ---------------- DB Orchestration Services ----------------

export interface PersistBracketOptions {
  startDate?: string;
  matchDurationMinutes?: number;
  breakMinutes?: number;
  venue?: string;
  replaceExisting?: boolean;
}

export async function generateAndPersistBracket(
  tournamentId: string,
  organiserId: Types.ObjectId,
  options: PersistBracketOptions = {}
): Promise<{ tournament: ITournament; plan: BracketPlan; matches: IMatch[] }> {
  const tournament = await TournamentModel.findById(tournamentId);
  if (!tournament) {
    throw new ApiError(404, 'Tournament not found.');
  }

  if (String(tournament.organiser) !== String(organiserId)) {
    throw new ApiError(403, 'Only the organiser who created this tournament may generate its bracket.');
  }

  if (tournament.status === 'completed') {
    throw new ApiError(400, 'Cannot generate fixtures for a completed tournament.');
  }

  const existingMatches = await MatchModel.find({ tournament: tournament._id });
  const hasStartedMatches = existingMatches.some(
    (m) => m.status === 'live' || m.status === 'completed' || m.status === 'walkover'
  );

  if (hasStartedMatches) {
    throw new ApiError(
      409,
      'Cannot regenerate fixtures because one or more matches have already started or completed.'
    );
  }

  if (existingMatches.length > 0 && !options.replaceExisting) {
    throw new ApiError(
      409,
      'Fixtures already exist for this tournament. Confirm regeneration to replace upcoming unplayed matches.'
    );
  }

  // Strictly only approved teams enter the bracket
  const approvedTeams = await TeamModel.find({
    tournament: tournament._id,
    status: 'approved',
  }).sort({ seed: 1, createdAt: 1, name: 1 });

  if (approvedTeams.length < 2) {
    throw new ApiError(
      400,
      `At least 2 approved teams are required to generate a bracket (currently ${approvedTeams.length} approved).`
    );
  }

  const teamInputs: SeedTeamInput[] = approvedTeams.map((t, idx) => ({
    id: String(t._id),
    name: t.name,
    shortName: t.shortName,
    seed: t.seed ?? idx + 1,
  }));

  const parsedStart = options.startDate ? new Date(options.startDate) : new Date(tournament.startDate);
  if (Number.isNaN(parsedStart.getTime())) {
    throw new ApiError(400, 'Invalid schedule start date provided.');
  }

  const matchDurationMinutes = options.matchDurationMinutes ?? tournament.matchDurationMinutes ?? 60;
  const breakMinutes = options.breakMinutes ?? tournament.breakMinutes ?? 15;
  const venue = options.venue?.trim() || tournament.venue;

  const plan =
    tournament.format === 'Knockout'
      ? generateKnockoutPlan(teamInputs, {
          startDate: parsedStart,
          matchDurationMinutes,
          breakMinutes,
          venue,
        })
      : generateRoundRobinPlan(teamInputs, {
          startDate: parsedStart,
          matchDurationMinutes,
          breakMinutes,
          venue,
        });

  const hardConflicts = plan.conflicts.filter((c) => c.severity === 'error');
  if (hardConflicts.length > 0) {
    throw new ApiError(409, hardConflicts[0].message, hardConflicts);
  }

  // Replace existing unstarted matches cleanly
  if (existingMatches.length > 0) {
    await MatchModel.deleteMany({ tournament: tournament._id });
  }

  // Persist seeds on approved teams
  await Promise.all(
    teamInputs.map((t, idx) =>
      TeamModel.findByIdAndUpdate(t.id, { $set: { seed: t.seed ?? idx + 1 } })
    )
  );

  // Create matches first without nextMatch links, then wire links by code
  const docsToInsert = plan.matches.map((pm) => ({
    code: pm.code,
    tournament: tournament._id,
    sport: tournament.sport,
    round: pm.round,
    roundNumber: pm.roundNumber,
    bracketSlot: pm.bracketSlot,
    nextMatch: null,
    nextMatchSide: pm.nextMatchSide,
    teamA: {
      team: pm.teamA.teamId ? new mongoose.Types.ObjectId(pm.teamA.teamId) : null,
      name: pm.teamA.name,
      shortName: pm.teamA.shortName,
      score: 0,
      subScore: '',
    },
    teamB: {
      team: pm.teamB.teamId ? new mongoose.Types.ObjectId(pm.teamB.teamId) : null,
      name: pm.teamB.name,
      shortName: pm.teamB.shortName,
      score: 0,
      subScore: '',
    },
    scheduledStart: pm.scheduledStart,
    durationMinutes: pm.durationMinutes,
    venue: pm.venue,
    status: 'upcoming' as const,
    winner: null,
    scoreSummary:
      pm.teamA.teamId && pm.teamB.teamId
        ? 'Scheduled fixture'
        : 'Awaiting winner from feeder match',
    predictionPoints: pm.round === 'Final' ? 50 : pm.round === 'Semifinal' ? 35 : 20,
  }));

  const inserted = (await MatchModel.insertMany(docsToInsert)) as unknown as IMatch[];
  const codeToId = new Map<string, Types.ObjectId>(
    inserted.map((doc) => [doc.code, doc._id as Types.ObjectId])
  );

  // Wire nextMatch references for Knockout brackets
  const linkUpdates: Promise<unknown>[] = [];
  for (const pm of plan.matches) {
    if (!pm.nextMatchCode) continue;
    const currentId = codeToId.get(pm.code);
    const nextId = codeToId.get(pm.nextMatchCode);
    if (currentId && nextId) {
      linkUpdates.push(
        MatchModel.findByIdAndUpdate(currentId, {
          $set: { nextMatch: nextId, nextMatchSide: pm.nextMatchSide },
        })
      );
    }
  }
  if (linkUpdates.length > 0) {
    await Promise.all(linkUpdates);
  }

  // Update tournament metadata & explicit bye records (no fake played bye matches!)
  tournament.matchDurationMinutes = matchDurationMinutes;
  tournament.breakMinutes = breakMinutes;
  tournament.bracketGenerated = true;
  tournament.bracketSize = plan.bracketSize;
  tournament.totalRounds = plan.totalRounds;
  tournament.byes = plan.byes.map((b) => ({
    team: new mongoose.Types.ObjectId(b.teamId),
    name: b.name,
    shortName: b.shortName,
    seed: b.seed,
    round: b.round,
    targetMatchCode: b.targetMatchCode,
  }));
  tournament.championTeam = null;
  tournament.generatedAt = new Date();
  await tournament.save();

  const finalMatches = await MatchModel.find({ tournament: tournament._id }).sort({
    roundNumber: 1,
    bracketSlot: 1,
  });

  emitBracketUpdated({
    tournamentId: String(tournament._id),
    matchCount: finalMatches.length,
    byeCount: plan.byeCount,
    reason: existingMatches.length > 0 ? 'regenerated' : 'generated',
    updatedAt: new Date().toISOString(),
  });

  return { tournament, plan, matches: finalMatches };
}

/**
 * Finalizes a match result (or walkover) after validating state transition,
 * participants, and score integrity. Advances winner only after confirmation.
 */
export async function finalizeMatchAndAdvance(
  match: IMatch,
  winnerTeamId: string,
  options: { isWalkover?: boolean; summary?: string; confirmedBy?: Types.ObjectId } = {}
): Promise<IMatch> {
  const nextStatus = options.isWalkover ? 'walkover' : 'completed';
  validateMatchTransition(match.status, nextStatus);
  validateScoreInput(match.teamA.score, match.teamB.score);

  const teamAId = match.teamA.team ? String(match.teamA.team) : null;
  const teamBId = match.teamB.team ? String(match.teamB.team) : null;

  if (!teamAId || !teamBId) {
    if (!options.isWalkover || (!teamAId && !teamBId)) {
      throw new ApiError(
        400,
        'Both teams must be assigned to this match before confirming a result.'
      );
    }
  }

  if (teamAId && teamBId && teamAId === teamBId) {
    throw new ApiError(400, 'Invalid fixture: both sides reference the same team.');
  }

  const isTeamAWinner = teamAId === winnerTeamId;
  const isTeamBWinner = teamBId === winnerTeamId;

  if (!isTeamAWinner && !isTeamBWinner) {
    throw new ApiError(400, 'Selected winner is not a participant in this match.');
  }

  const winnerSide = isTeamAWinner ? match.teamA : match.teamB;
  const loserSide = isTeamAWinner ? match.teamB : match.teamA;
  const winnerObjId = winnerSide.team as Types.ObjectId;
  const loserObjId = loserSide.team as Types.ObjectId | null;

  match.status = nextStatus;
  match.winner = winnerObjId;
  match.periodLabel = options.isWalkover ? 'Walkover' : 'Final';
  if (options.confirmedBy) {
    match.confirmedBy = options.confirmedBy;
  }
  match.confirmedAt = new Date();

  if (options.isWalkover) {
    if (isTeamAWinner) {
      match.teamA.subScore = 'W/O';
      match.teamB.subScore = 'WD';
    } else {
      match.teamB.subScore = 'W/O';
      match.teamA.subScore = 'WD';
    }
  }

  match.scoreSummary =
    options.summary?.trim() ||
    (options.isWalkover
      ? `${winnerSide.name} advanced via walkover — ${loserSide.name} withdrew`
      : `${winnerSide.name} defeated ${loserSide.name}`);
  match.resultVersion = (match.resultVersion || 0) + 1;

  await match.save();

  // Advance winner into next linked bracket fixture
  if (match.nextMatch && match.nextMatchSide) {
    const nextMatch = await MatchModel.findById(match.nextMatch);
    if (nextMatch) {
      if (nextMatch.status === 'completed' || nextMatch.status === 'walkover') {
        throw new ApiError(
          409,
          `Cannot advance winner into ${nextMatch.code} because that fixture is already finalized.`
        );
      }

      const oppositeSideKey = match.nextMatchSide === 'teamA' ? 'teamB' : 'teamA';
      const oppositeTeamId = nextMatch[oppositeSideKey]?.team
        ? String(nextMatch[oppositeSideKey].team)
        : null;
      if (oppositeTeamId && oppositeTeamId === String(winnerObjId)) {
        throw new ApiError(
          409,
          `Advancing ${winnerSide.name} would create a self-match in ${nextMatch.code}.`
        );
      }

      nextMatch[match.nextMatchSide] = {
        team: winnerObjId,
        name: winnerSide.name,
        shortName: winnerSide.shortName,
        score: 0,
        subScore: '',
      };
      nextMatch.scoreSummary =
        nextMatch.teamA.team && nextMatch.teamB.team
          ? 'Both teams confirmed — ready to play'
          : 'Fixture updated from previous round';
      await nextMatch.save();
    }
  }

  // Update team win/loss and recent form
  await TeamModel.findByIdAndUpdate(winnerObjId, {
    $inc: { wins: 1 },
    $push: { recentForm: { $each: ['W'], $slice: -5 } },
  });
  if (loserObjId) {
    await TeamModel.findByIdAndUpdate(loserObjId, {
      $inc: { losses: 1 },
      $push: { recentForm: { $each: ['L'], $slice: -5 } },
    });
  }

  // If this was the Grand Final, update tournament status & champion
  if (match.round === 'Final') {
    await TournamentModel.findByIdAndUpdate(match.tournament, {
      status: 'completed',
      championTeam: winnerObjId,
    });
  }

  // Settle all predictions idempotently (awards points strictly once per result)
  await settlePredictionsForMatch(match, winnerObjId, {
    corrected: false,
    resultVersion: match.resultVersion,
  });

  return match;
}

/**
 * Safely corrects an officially confirmed match result (organiser-only).
 * Blocks silent rewriting of downstream bracket history if the next fixture
 * has already started or completed, reverses old team W/L records when winner
 * changes, updates nextMatch/champion slot, recalculates all prediction points
 * idempotently, and broadcasts the correction live.
 */
export async function correctMatchResult(
  matchId: string,
  actorId: Types.ObjectId,
  input: {
    winnerTeamId: string;
    scoreA?: number;
    scoreB?: number;
    summary?: string;
    reason: string;
  }
): Promise<{ match: IMatch; nextMatch: IMatch | null; settlement: { total: number; updated: number; wonCount: number; lostCount: number } }> {
  const cleanReason = input.reason?.trim();
  if (!cleanReason || cleanReason.length < 3) {
    throw new ApiError(400, 'Please provide a clear reason (at least 3 characters) for correcting this result.');
  }

  const match = await MatchModel.findById(matchId);
  if (!match) {
    throw new ApiError(404, 'Match not found.');
  }
  if (match.status !== 'completed' && match.status !== 'walkover') {
    throw new ApiError(400, 'Only completed or walkover matches can be corrected.');
  }

  validateScoreInput(input.scoreA, input.scoreB);
  if (input.scoreA !== undefined) match.teamA.score = input.scoreA;
  if (input.scoreB !== undefined) match.teamB.score = input.scoreB;

  const teamAId = match.teamA.team ? String(match.teamA.team) : null;
  const teamBId = match.teamB.team ? String(match.teamB.team) : null;
  const isTeamAWinner = teamAId === input.winnerTeamId;
  const isTeamBWinner = teamBId === input.winnerTeamId;

  if (!isTeamAWinner && !isTeamBWinner) {
    throw new ApiError(400, 'Selected winner is not a participant in this match.');
  }

  if (teamAId && teamBId) {
    if (match.teamA.score > match.teamB.score && isTeamBWinner) {
      throw new ApiError(
        400,
        `Winner selection conflicts with corrected score (${match.teamA.name} leads ${match.teamA.score}–${match.teamB.score}).`
      );
    }
    if (match.teamB.score > match.teamA.score && isTeamAWinner) {
      throw new ApiError(
        400,
        `Winner selection conflicts with corrected score (${match.teamB.name} leads ${match.teamB.score}–${match.teamA.score}).`
      );
    }
    if (match.teamA.score === match.teamB.score && !input.summary?.trim() && match.status === 'completed') {
      throw new ApiError(
        400,
        'Corrected scores are tied. Please include a tiebreak summary (e.g., Super Over / Penalties).'
      );
    }
  }

  const prevWinnerId = match.winner ? String(match.winner) : null;
  const winnerChanged = prevWinnerId !== input.winnerTeamId;
  const newWinnerSide = isTeamAWinner ? match.teamA : match.teamB;
  const newLoserSide = isTeamAWinner ? match.teamB : match.teamA;
  const newWinnerObjId = newWinnerSide.team as Types.ObjectId;
  const newLoserObjId = newLoserSide.team as Types.ObjectId | null;

  let updatedNextMatch: IMatch | null = null;
  if (match.nextMatch && match.nextMatchSide) {
    const nextMatch = await MatchModel.findById(match.nextMatch);
    if (nextMatch && winnerChanged) {
      if (nextMatch.status === 'live' || nextMatch.status === 'completed' || nextMatch.status === 'walkover') {
        throw new ApiError(
          409,
          `Cannot change the winner of ${match.code} because downstream fixture ${nextMatch.code} has already started or completed.`
        );
      }

      const oppositeSideKey = match.nextMatchSide === 'teamA' ? 'teamB' : 'teamA';
      const oppositeTeamId = nextMatch[oppositeSideKey]?.team
        ? String(nextMatch[oppositeSideKey].team)
        : null;
      if (oppositeTeamId && oppositeTeamId === String(newWinnerObjId)) {
        throw new ApiError(
          409,
          `Correcting winner to ${newWinnerSide.name} would create a self-match in ${nextMatch.code}.`
        );
      }

      nextMatch[match.nextMatchSide] = {
        team: newWinnerObjId,
        name: newWinnerSide.name,
        shortName: newWinnerSide.shortName,
        score: 0,
        subScore: '',
      };
      nextMatch.scoreSummary = `Updated after result correction on ${match.code}`;
      await nextMatch.save();
      updatedNextMatch = nextMatch;
    } else if (nextMatch) {
      updatedNextMatch = nextMatch;
    }
  }

  // Safely adjust team W/L counts if the official winner changed
  if (winnerChanged && prevWinnerId) {
    const oldWinner = await TeamModel.findById(prevWinnerId);
    if (oldWinner) {
      oldWinner.wins = Math.max(0, (oldWinner.wins || 0) - 1);
      oldWinner.losses = (oldWinner.losses || 0) + 1;
      await oldWinner.save();
    }
    const newWinnerDoc = await TeamModel.findById(newWinnerObjId);
    if (newWinnerDoc) {
      newWinnerDoc.wins = (newWinnerDoc.wins || 0) + 1;
      newWinnerDoc.losses = Math.max(0, (newWinnerDoc.losses || 0) - 1);
      await newWinnerDoc.save();
    }
  }

  match.winner = newWinnerObjId;
  match.confirmedBy = actorId;
  match.confirmedAt = new Date();
  match.correctionReason = cleanReason;
  match.resultVersion = (match.resultVersion || 1) + 1;
  match.scoreSummary =
    input.summary?.trim() ||
    `${newWinnerSide.name} defeated ${newLoserSide.name} (Corrected: ${cleanReason})`;
  if (match.status === 'walkover') {
    if (isTeamAWinner) {
      match.teamA.subScore = 'W/O';
      match.teamB.subScore = 'WD';
    } else {
      match.teamB.subScore = 'W/O';
      match.teamA.subScore = 'WD';
    }
  }
  await match.save();

  // Keep Grand Final champion in sync
  let tournamentStatus: string | undefined;
  let championTeamId: string | null | undefined;
  if (match.round === 'Final') {
    const updatedTournament = await TournamentModel.findByIdAndUpdate(
      match.tournament,
      { status: 'completed', championTeam: newWinnerObjId },
      { new: true }
    );
    if (updatedTournament) {
      tournamentStatus = updatedTournament.status;
      championTeamId = updatedTournament.championTeam ? String(updatedTournament.championTeam) : null;
    }
  }

  // Safely recalculate prediction points for all predictions on this match
  const settlement = await settlePredictionsForMatch(match, newWinnerObjId, {
    corrected: true,
    resultVersion: match.resultVersion,
  });

  emitResultConfirmed({
    tournamentId: String(match.tournament),
    match: match.toJSON() as unknown as Record<string, unknown>,
    nextMatch: updatedNextMatch ? (updatedNextMatch.toJSON() as unknown as Record<string, unknown>) : null,
    tournamentStatus,
    championTeamId,
    corrected: true,
    reason: cleanReason,
    updatedAt: new Date().toISOString(),
  });

  // Unused local reference guard
  void newLoserObjId;

  return { match, nextMatch: updatedNextMatch, settlement };
}

/**
 * Handles explicit, validated team withdrawal without silently rewriting
 * completed match history. Only upcoming/live fixtures involving the withdrawn
 * team are converted to walkovers (when an opponent is already assigned).
 */
export async function handleTeamWithdrawal(
  teamId: string,
  actorId: Types.ObjectId
): Promise<{
  team: InstanceType<typeof TeamModel>;
  walkoverMatchCodes: string[];
  preservedCompletedMatches: number;
  pendingSlotMatches: string[];
}> {
  const team = await TeamModel.findById(teamId);
  if (!team) {
    throw new ApiError(404, 'Team not found.');
  }

  if (team.status === 'withdrawn') {
    throw new ApiError(400, `Team "${team.name}" is already withdrawn.`);
  }
  if (team.status === 'rejected') {
    throw new ApiError(400, 'Rejected teams cannot be withdrawn.');
  }

  // Never rewrite completed or walkover history
  const preservedCompletedMatches = await MatchModel.countDocuments({
    tournament: team.tournament,
    status: { $in: ['completed', 'walkover'] },
    $or: [{ 'teamA.team': team._id }, { 'teamB.team': team._id }],
  });

  team.status = 'withdrawn';
  await team.save();

  // Process only unfinalized fixtures chronologically
  const activeMatches = await MatchModel.find({
    tournament: team.tournament,
    status: { $in: ['upcoming', 'live'] },
    $or: [{ 'teamA.team': team._id }, { 'teamB.team': team._id }],
  }).sort({ roundNumber: 1, bracketSlot: 1 });

  const walkoverMatchCodes: string[] = [];
  const pendingSlotMatches: string[] = [];

  for (const match of activeMatches) {
    const oppTeamId =
      String(match.teamA.team) === String(team._id)
        ? match.teamB.team
        : match.teamA.team;

    if (oppTeamId) {
      await finalizeMatchAndAdvance(match, String(oppTeamId), {
        isWalkover: true,
        summary: `Automatic walkover — ${team.name} withdrew`,
        confirmedBy: actorId,
      });
      walkoverMatchCodes.push(match.code);
    } else {
      // Opponent TBD (waiting on feeder match) — note withdrawal without erasing history
      match.scoreSummary = `${team.name} withdrew — awaiting organiser resolution once opponent advances`;
      await match.save();
      pendingSlotMatches.push(match.code);
    }
  }

  return {
    team,
    walkoverMatchCodes,
    preservedCompletedMatches,
    pendingSlotMatches,
  };
}
