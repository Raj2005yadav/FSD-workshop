import { GraphQLError } from 'graphql';
import mongoose from 'mongoose';
import { getDbStatus } from '../config/db';
import { MatchModel } from '../models/Match';
import { PredictionModel } from '../models/Prediction';
import { TeamModel } from '../models/Team';
import { TournamentModel } from '../models/Tournament';
import { UserModel, type UserRole } from '../models/User';
import { computeRoundRobinStandings } from '../services/bracketService';
import { queryLeaderboard } from '../services/predictionService';
import { getHallOfFameData, getStatsSummary } from '../services/statsService';

export interface GraphQLUser {
  id: string;
  role: UserRole;
  name: string;
}

export interface GraphQLContext {
  user: GraphQLUser | null;
  authError?: string;
}

const VALID_SPORTS = ['Cricket', 'Football', 'Valorant', 'BGMI', 'Badminton', 'Table Tennis'];
const VALID_TOURNAMENT_STATUS = ['upcoming', 'live', 'completed'];
const VALID_TEAM_STATUS = ['pending', 'approved', 'rejected', 'withdrawn'];
const VALID_MATCH_STATUS = ['upcoming', 'live', 'completed', 'walkover'];

const RANKING_RULE =
  'Standard competition ranking (ties share rank, e.g. 1, 2, 2, 4): Total Points (desc) → Correct Picks (desc) → Accuracy % on settled picks (desc). Ties are listed alphabetically.';

function clampLimit(val: number | undefined, fallback: number, max: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : fallback;
  return Math.min(Math.max(1, n), max);
}

function assertDbConnected(): void {
  if (!getDbStatus().connected) {
    throw new GraphQLError('MongoDB is not connected. Please retry once the database is online.', {
      extensions: { code: 'SERVICE_UNAVAILABLE' },
    });
  }
}

function assertValidObjectId(id: string, label: string): void {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new GraphQLError(`Invalid ${label} ID format.`, {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
}

function requireAuth(ctx: GraphQLContext): GraphQLUser {
  if (!ctx.user) {
    throw new GraphQLError(ctx.authError || 'Authentication required for this query.', {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }
  return ctx.user;
}

function requireRole(ctx: GraphQLContext, allowed: UserRole[]): GraphQLUser {
  const user = requireAuth(ctx);
  if (!allowed.includes(user.role)) {
    throw new GraphQLError('You do not have permission to access this data.', {
      extensions: { code: 'FORBIDDEN' },
    });
  }
  return user;
}

// Lean doc mappers (strictly omit passwordHash, email, internal __v)
function formatMatch(doc: Record<string, unknown>) {
  const teamA = (doc.teamA as Record<string, unknown>) || {};
  const teamB = (doc.teamB as Record<string, unknown>) || {};
  const start = doc.scheduledStart ? new Date(String(doc.scheduledStart)) : new Date();
  const updated = doc.updatedAt ? new Date(String(doc.updatedAt)) : new Date();
  return {
    id: String(doc._id),
    code: String(doc.code || ''),
    tournamentId: String(doc.tournament || ''),
    sport: String(doc.sport || ''),
    round: String(doc.round || ''),
    roundNumber: Number(doc.roundNumber || 1),
    bracketSlot: Number(doc.bracketSlot || 1),
    nextMatchId: doc.nextMatch ? String(doc.nextMatch) : null,
    nextMatchSide: doc.nextMatchSide ? String(doc.nextMatchSide) : null,
    teamA: {
      teamId: teamA.team ? String(teamA.team) : null,
      name: String(teamA.name || 'TBD'),
      shortName: String(teamA.shortName || 'TBD'),
      score: Number(teamA.score || 0),
      subScore: teamA.subScore ? String(teamA.subScore) : '',
    },
    teamB: {
      teamId: teamB.team ? String(teamB.team) : null,
      name: String(teamB.name || 'TBD'),
      shortName: String(teamB.shortName || 'TBD'),
      score: Number(teamB.score || 0),
      subScore: teamB.subScore ? String(teamB.subScore) : '',
    },
    status: String(doc.status || 'upcoming'),
    winnerTeamId: doc.winner ? String(doc.winner) : null,
    scheduledStart: start.toISOString(),
    durationMinutes: Number(doc.durationMinutes || 60),
    venue: String(doc.venue || ''),
    periodLabel: doc.periodLabel ? String(doc.periodLabel) : '',
    scoreSummary: doc.scoreSummary ? String(doc.scoreSummary) : '',
    predictionPoints: Number(doc.predictionPoints || 20),
    resultVersion: Number(doc.resultVersion || 0),
    correctionReason: doc.correctionReason ? String(doc.correctionReason) : '',
    updatedAt: updated.toISOString(),
  };
}

function formatTeam(doc: Record<string, unknown>) {
  const wins = Number(doc.wins || 0);
  const losses = Number(doc.losses || 0);
  const draws = Number(doc.draws || 0);
  const played = wins + losses + draws;
  const players = Array.isArray(doc.players) ? doc.players : [];
  return {
    id: String(doc._id),
    name: String(doc.name || ''),
    shortName: String(doc.shortName || ''),
    tournamentId: String(doc.tournament || ''),
    sport: String(doc.sport || ''),
    department: String(doc.department || ''),
    captainName: String(doc.captainName || ''),
    status: String(doc.status || 'pending'),
    seed: typeof doc.seed === 'number' ? doc.seed : null,
    playerCount: players.length,
    wins,
    losses,
    draws,
    played,
    winRate: played > 0 ? Math.round((wins / played) * 100) : 0,
    recentForm: Array.isArray(doc.recentForm) ? doc.recentForm.map(String) : [],
  };
}

function formatTournament(doc: Record<string, unknown>) {
  const rawByes = Array.isArray(doc.byes) ? (doc.byes as Array<Record<string, unknown>>) : [];
  return {
    id: String(doc._id),
    code: String(doc.code || ''),
    name: String(doc.name || ''),
    sport: String(doc.sport || ''),
    category: String(doc.category || 'Sports'),
    format: String(doc.format || 'Knockout'),
    status: String(doc.status || 'upcoming'),
    startDate: doc.startDate ? new Date(String(doc.startDate)).toISOString() : '',
    endDate: doc.endDate ? new Date(String(doc.endDate)).toISOString() : '',
    venue: String(doc.venue || ''),
    maxTeams: Number(doc.maxTeams || 8),
    description: String(doc.description || ''),
    prizeNote: String(doc.prizeNote || ''),
    rules: Array.isArray(doc.rules) ? doc.rules.map(String) : [],
    bracketGenerated: Boolean(doc.bracketGenerated),
    bracketSize: Number(doc.bracketSize || 0),
    totalRounds: Number(doc.totalRounds || 0),
    championTeamId: doc.championTeam ? String(doc.championTeam) : null,
    byes: rawByes.map((b) => ({
      teamId: String(b.team || ''),
      name: String(b.name || ''),
      shortName: String(b.shortName || ''),
      seed: Number(b.seed || 1),
      round: String(b.round || ''),
      targetMatchCode: String(b.targetMatchCode || ''),
    })),
  };
}

async function computeTournamentStandingsById(tournamentId: string) {
  const [teams, matches] = await Promise.all([
    TeamModel.find({ tournament: tournamentId })
      .select('name shortName department status')
      .lean(),
    MatchModel.find({ tournament: tournamentId })
      .select('status winner teamA teamB')
      .lean(),
  ]);

  return computeRoundRobinStandings(
    teams.map((t) => ({
      id: String(t._id),
      name: t.name,
      shortName: t.shortName,
      department: t.department,
      status: t.status,
    })),
    matches.map((m) => ({
      status: m.status,
      winnerTeamId: m.winner ? String(m.winner) : null,
      teamA: {
        teamId: m.teamA?.team ? String(m.teamA.team) : null,
        score: Number(m.teamA?.score || 0),
      },
      teamB: {
        teamId: m.teamB?.team ? String(m.teamB.team) : null,
        score: Number(m.teamB?.score || 0),
      },
    }))
  );
}

export const resolvers = {
  Query: {
    health: () => {
      const db = getDbStatus();
      return {
        status: db.connected ? 'ok' : 'degraded',
        database: db.connected ? 'connected' : 'disconnected',
        configured: db.configured,
        service: 'bracketbuzz-graphql',
        timestamp: new Date().toISOString(),
      };
    },

    tournaments: async (
      _parent: unknown,
      args: { status?: string; sport?: string; limit?: number }
    ) => {
      assertDbConnected();
      const filter: Record<string, unknown> = {};
      if (args.status) {
        if (!VALID_TOURNAMENT_STATUS.includes(args.status)) {
          throw new GraphQLError('Invalid tournament status filter.', {
            extensions: { code: 'BAD_USER_INPUT' },
          });
        }
        filter.status = args.status;
      }
      if (args.sport) {
        if (!VALID_SPORTS.includes(args.sport)) {
          throw new GraphQLError('Invalid sport filter.', {
            extensions: { code: 'BAD_USER_INPUT' },
          });
        }
        filter.sport = args.sport;
      }
      const docs = await TournamentModel.find(filter)
        .sort({ startDate: -1 })
        .limit(clampLimit(args.limit, 20, 50))
        .lean();
      return docs.map((d) => formatTournament(d as unknown as Record<string, unknown>));
    },

    tournament: async (_parent: unknown, args: { id: string }) => {
      assertDbConnected();
      assertValidObjectId(args.id, 'tournament');
      const doc = await TournamentModel.findById(args.id).lean();
      return doc ? formatTournament(doc as unknown as Record<string, unknown>) : null;
    },

    tournamentStandings: async (_parent: unknown, args: { tournamentId: string }) => {
      assertDbConnected();
      assertValidObjectId(args.tournamentId, 'tournament');
      return computeTournamentStandingsById(args.tournamentId);
    },

    teams: async (
      _parent: unknown,
      args: { tournamentId?: string; sport?: string; status?: string; limit?: number }
    ) => {
      assertDbConnected();
      const filter: Record<string, unknown> = {};
      if (args.tournamentId) {
        assertValidObjectId(args.tournamentId, 'tournament');
        filter.tournament = args.tournamentId;
      }
      if (args.sport) {
        if (!VALID_SPORTS.includes(args.sport)) {
          throw new GraphQLError('Invalid sport filter.', {
            extensions: { code: 'BAD_USER_INPUT' },
          });
        }
        filter.sport = args.sport;
      }
      if (args.status) {
        if (!VALID_TEAM_STATUS.includes(args.status)) {
          throw new GraphQLError('Invalid team status filter.', {
            extensions: { code: 'BAD_USER_INPUT' },
          });
        }
        filter.status = args.status;
      }
      const docs = await TeamModel.find(filter)
        .sort({ wins: -1, losses: 1, name: 1 })
        .limit(clampLimit(args.limit, 50, 100))
        .lean();
      return docs.map((d) => formatTeam(d as unknown as Record<string, unknown>));
    },

    team: async (_parent: unknown, args: { id: string }) => {
      assertDbConnected();
      assertValidObjectId(args.id, 'team');
      const doc = await TeamModel.findById(args.id).lean();
      return doc ? formatTeam(doc as unknown as Record<string, unknown>) : null;
    },

    matches: async (
      _parent: unknown,
      args: {
        tournamentId?: string;
        sport?: string;
        status?: string;
        teamId?: string;
        limit?: number;
      }
    ) => {
      assertDbConnected();
      const filter: Record<string, unknown> = {};
      if (args.tournamentId) {
        assertValidObjectId(args.tournamentId, 'tournament');
        filter.tournament = args.tournamentId;
      }
      if (args.sport) {
        if (!VALID_SPORTS.includes(args.sport)) {
          throw new GraphQLError('Invalid sport filter.', {
            extensions: { code: 'BAD_USER_INPUT' },
          });
        }
        filter.sport = args.sport;
      }
      if (args.status) {
        if (!VALID_MATCH_STATUS.includes(args.status)) {
          throw new GraphQLError('Invalid match status filter.', {
            extensions: { code: 'BAD_USER_INPUT' },
          });
        }
        filter.status = args.status;
      }
      if (args.teamId) {
        assertValidObjectId(args.teamId, 'team');
        filter.$or = [{ 'teamA.team': args.teamId }, { 'teamB.team': args.teamId }];
      }
      const docs = await MatchModel.find(filter)
        .sort({ scheduledStart: -1, roundNumber: 1, bracketSlot: 1 })
        .limit(clampLimit(args.limit, 50, 100))
        .lean();
      return docs.map((d) => formatMatch(d as unknown as Record<string, unknown>));
    },

    leaderboard: async (_parent: unknown, args: { limit?: number }) => {
      assertDbConnected();
      const all = await queryLeaderboard();
      const entries = all.slice(0, clampLimit(args.limit, 50, 100));
      return {
        rankingRule: RANKING_RULE,
        count: entries.length,
        entries,
      };
    },

    stats: async (_parent: unknown, args: { topTeamsLimit?: number }) => {
      assertDbConnected();
      return getStatsSummary(clampLimit(args.topTeamsLimit, 12, 50));
    },

    hallOfFame: async (_parent: unknown, args: { sport?: string; limit?: number }) => {
      assertDbConnected();
      if (args.sport && args.sport !== 'All' && !VALID_SPORTS.includes(args.sport)) {
        throw new GraphQLError('Invalid sport filter.', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
      return getHallOfFameData(args.sport, clampLimit(args.limit, 20, 50));
    },

    myPredictions: async (
      _parent: unknown,
      args: { limit?: number },
      ctx: GraphQLContext
    ) => {
      assertDbConnected();
      const user = requireAuth(ctx);
      const docs = await PredictionModel.find({ fan: user.id })
        .sort({ createdAt: -1 })
        .limit(clampLimit(args.limit, 50, 100))
        .lean();
      return docs.map((p) => ({
        id: String(p._id),
        matchId: String(p.match),
        tournamentId: String(p.tournament),
        selectedWinnerId: String(p.selectedWinner),
        selectedWinnerName: p.selectedWinnerName,
        outcome: p.outcome,
        points: p.points,
        createdAt: new Date(p.createdAt).toISOString(),
        settledAt: p.settledAt ? new Date(p.settledAt).toISOString() : null,
      }));
    },

    adminSummary: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      assertDbConnected();
      requireRole(ctx, ['organiser']);
      const [
        pendingTeams,
        totalUsers,
        organisers,
        scorers,
        fans,
        completedMatches,
        liveMatches,
      ] = await Promise.all([
        TeamModel.countDocuments({ status: 'pending' }),
        UserModel.countDocuments(),
        UserModel.countDocuments({ role: 'organiser' }),
        UserModel.countDocuments({ role: 'scorer' }),
        UserModel.countDocuments({ role: 'fan' }),
        MatchModel.countDocuments({ status: { $in: ['completed', 'walkover'] } }),
        MatchModel.countDocuments({ status: 'live' }),
      ]);
      return {
        pendingTeams,
        totalUsers,
        organisers,
        scorers,
        fans,
        completedMatches,
        liveMatches,
      };
    },
  },

  Tournament: {
    registeredTeamsCount: async (parent: { id: string }) =>
      TeamModel.countDocuments({ tournament: parent.id }),
    approvedTeamsCount: async (parent: { id: string }) =>
      TeamModel.countDocuments({ tournament: parent.id, status: 'approved' }),
    teams: async (
      parent: { id: string },
      args: { status?: string; limit?: number }
    ) => {
      const filter: Record<string, unknown> = { tournament: parent.id };
      if (args.status && VALID_TEAM_STATUS.includes(args.status)) {
        filter.status = args.status;
      }
      const docs = await TeamModel.find(filter)
        .sort({ seed: 1, wins: -1, name: 1 })
        .limit(clampLimit(args.limit, 64, 64))
        .lean();
      return docs.map((d) => formatTeam(d as unknown as Record<string, unknown>));
    },
    matches: async (
      parent: { id: string },
      args: { status?: string; limit?: number }
    ) => {
      const filter: Record<string, unknown> = { tournament: parent.id };
      if (args.status && VALID_MATCH_STATUS.includes(args.status)) {
        filter.status = args.status;
      }
      const docs = await MatchModel.find(filter)
        .sort({ roundNumber: 1, bracketSlot: 1 })
        .limit(clampLimit(args.limit, 100, 100))
        .lean();
      return docs.map((d) => formatMatch(d as unknown as Record<string, unknown>));
    },
    standings: async (parent: { id: string }) => computeTournamentStandingsById(parent.id),
  },

  Team: {
    matches: async (parent: { id: string }, args: { limit?: number }) => {
      const docs = await MatchModel.find({
        $or: [{ 'teamA.team': parent.id }, { 'teamB.team': parent.id }],
      })
        .sort({ scheduledStart: -1 })
        .limit(clampLimit(args.limit, 20, 50))
        .lean();
      return docs.map((d) => formatMatch(d as unknown as Record<string, unknown>));
    },
  },
};
