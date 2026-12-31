import type { Request, Response } from 'express';
import { MatchModel } from '../models/Match';
import { TeamModel } from '../models/Team';
import { TournamentModel } from '../models/Tournament';
import { escapeRegex } from '../middleware/validate';
import {
  computeRoundRobinStandings,
  generateAndPersistBracket,
} from '../services/bracketService';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

const VALID_SPORTS = ['Cricket', 'Football', 'Valorant', 'BGMI', 'Badminton', 'Table Tennis'];
const VALID_STATUSES = ['upcoming', 'live', 'completed'];
const VALID_FORMATS = ['Knockout', 'Round-Robin'];

function generateCode(sport: string): string {
  const prefix = sport.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'EVT';
  const suffix = Math.floor(100 + Math.random() * 899);
  return `BB-${prefix}-${suffix}`;
}

export const listTournaments = asyncHandler(async (req: Request, res: Response) => {
  const filter: Record<string, unknown> = {};

  if (typeof req.query.sport === 'string' && VALID_SPORTS.includes(req.query.sport)) {
    filter.sport = req.query.sport;
  }
  if (typeof req.query.status === 'string' && VALID_STATUSES.includes(req.query.status)) {
    filter.status = req.query.status;
  }
  if (typeof req.query.format === 'string' && VALID_FORMATS.includes(req.query.format)) {
    filter.format = req.query.format;
  }
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
    filter.$or = [{ name: regex }, { venue: regex }, { code: regex }, { sport: regex }];
  }

  const tournaments = await TournamentModel.find(filter)
    .populate('organiser', 'name email branch section')
    .populate('championTeam', 'name shortName department')
    .sort({ startDate: 1 });

  // Attach registered and approved team counts using MongoDB aggregation
  const counts = await TeamModel.aggregate([
    { $match: { status: { $ne: 'rejected' } } },
    {
      $group: {
        _id: '$tournament',
        count: { $sum: 1 },
        approvedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] },
        },
      },
    },
  ]);
  const countMap = new Map<string, { count: number; approvedCount: number }>(
    counts.map((c) => [
      String(c._id),
      { count: c.count as number, approvedCount: c.approvedCount as number },
    ])
  );

  const payload = tournaments.map((t) => {
    const stats = countMap.get(String(t._id));
    return {
      ...t.toJSON(),
      registeredTeamsCount: stats?.count ?? 0,
      approvedTeamsCount: stats?.approvedCount ?? 0,
    };
  });

  res.status(200).json({
    success: true,
    count: payload.length,
    tournaments: payload,
  });
});

export const getTournamentById = asyncHandler(async (req: Request, res: Response) => {
  const tournament = await TournamentModel.findById(req.params.id)
    .populate('organiser', 'name email branch section')
    .populate('championTeam', 'name shortName department');

  if (!tournament) {
    throw new ApiError(404, 'Tournament not found.');
  }

  const [teams, matches] = await Promise.all([
    TeamModel.find({ tournament: tournament._id }).sort({ status: 1, seed: 1, name: 1 }),
    MatchModel.find({ tournament: tournament._id }).sort({ roundNumber: 1, bracketSlot: 1 }),
  ]);

  res.status(200).json({
    success: true,
    tournament: {
      ...tournament.toJSON(),
      registeredTeamsCount: teams.filter((t) => t.status !== 'rejected').length,
      approvedTeamsCount: teams.filter((t) => t.status === 'approved').length,
    },
    teams: teams.map((t) => t.toJSON()),
    matches: matches.map((m) => m.toJSON()),
  });
});

export const createTournament = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, 'Authentication required.');

  const {
    name,
    sport,
    format,
    registrationStartDate,
    registrationEndDate,
    startDate,
    endDate,
    matchDurationMinutes,
    breakMinutes,
    venue,
    maxTeams,
    description,
    prizeNote,
    rules,
    featured,
  } = req.body;

  const parsedStart = new Date(startDate);
  const parsedEnd = new Date(endDate);
  if (Number.isNaN(parsedStart.getTime()) || Number.isNaN(parsedEnd.getTime())) {
    throw new ApiError(400, 'Please provide valid start and end dates.');
  }
  if (parsedEnd < parsedStart) {
    throw new ApiError(400, 'End date cannot be earlier than start date.');
  }

  const parsedRegStart = registrationStartDate ? new Date(registrationStartDate) : null;
  const parsedRegEnd = registrationEndDate ? new Date(registrationEndDate) : null;
  if (parsedRegStart && Number.isNaN(parsedRegStart.getTime())) {
    throw new ApiError(400, 'Invalid registration opening date.');
  }
  if (parsedRegEnd && Number.isNaN(parsedRegEnd.getTime())) {
    throw new ApiError(400, 'Invalid registration closing date.');
  }
  if (parsedRegStart && parsedRegEnd && parsedRegEnd < parsedRegStart) {
    throw new ApiError(400, 'Registration closing date cannot be earlier than opening date.');
  }

  const category = sport === 'Valorant' || sport === 'BGMI' ? 'Esports' : 'Sports';

  let code = generateCode(sport);
  while (await TournamentModel.exists({ code })) {
    code = generateCode(sport);
  }

  const tournament = await TournamentModel.create({
    code,
    name,
    sport,
    category,
    format,
    registrationStartDate: parsedRegStart,
    registrationEndDate: parsedRegEnd,
    startDate: parsedStart,
    endDate: parsedEnd,
    matchDurationMinutes: matchDurationMinutes ?? 60,
    breakMinutes: breakMinutes ?? 15,
    venue,
    maxTeams,
    description: description || '',
    prizeNote: prizeNote || 'Championship Trophy & Merit Certificates (No Cash Betting)',
    rules:
      Array.isArray(rules) && rules.length > 0
        ? rules
        : [
            'All players must carry valid college ID cards.',
            'Teams must report 15 minutes before the scheduled match slot.',
            'Withdrawal grants the opponent an automatic walkover.',
          ],
    status: 'upcoming',
    featured: Boolean(featured),
    organiser: req.user._id,
  });

  const populated = await tournament.populate('organiser', 'name email branch section');

  res.status(201).json({
    success: true,
    message: 'Tournament created successfully.',
    tournament: {
      ...populated.toJSON(),
      registeredTeamsCount: 0,
      approvedTeamsCount: 0,
    },
  });
});

export const updateTournament = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, 'Authentication required.');

  const tournament = await TournamentModel.findById(req.params.id);
  if (!tournament) {
    throw new ApiError(404, 'Tournament not found.');
  }

  // Ownership check: only the owning organiser can edit this tournament
  if (String(tournament.organiser) !== String(req.user._id)) {
    throw new ApiError(403, 'Only the organiser who created this tournament may modify it.');
  }

  // Guard format change once fixtures have started/completed
  if (req.body.format && req.body.format !== tournament.format) {
    const activeCount = await MatchModel.countDocuments({
      tournament: tournament._id,
      status: { $in: ['live', 'completed', 'walkover'] },
    });
    if (activeCount > 0) {
      throw new ApiError(
        409,
        'Cannot change tournament format after matches have started or completed.'
      );
    }
  }

  const updatable = [
    'name',
    'sport',
    'format',
    'venue',
    'maxTeams',
    'matchDurationMinutes',
    'breakMinutes',
    'description',
    'prizeNote',
    'rules',
    'status',
    'featured',
  ] as const;

  for (const field of updatable) {
    if (req.body[field] !== undefined) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (tournament as any)[field] = req.body[field];
    }
  }

  if (req.body.startDate !== undefined) {
    const d = new Date(req.body.startDate);
    if (Number.isNaN(d.getTime())) throw new ApiError(400, 'Invalid start date.');
    tournament.startDate = d;
  }
  if (req.body.endDate !== undefined) {
    const d = new Date(req.body.endDate);
    if (Number.isNaN(d.getTime())) throw new ApiError(400, 'Invalid end date.');
    tournament.endDate = d;
  }
  if (req.body.registrationStartDate !== undefined) {
    tournament.registrationStartDate = req.body.registrationStartDate
      ? new Date(req.body.registrationStartDate)
      : null;
  }
  if (req.body.registrationEndDate !== undefined) {
    tournament.registrationEndDate = req.body.registrationEndDate
      ? new Date(req.body.registrationEndDate)
      : null;
  }
  if (tournament.sport) {
    tournament.category =
      tournament.sport === 'Valorant' || tournament.sport === 'BGMI' ? 'Esports' : 'Sports';
  }

  await tournament.save();
  const [teamCount, approvedCount] = await Promise.all([
    TeamModel.countDocuments({ tournament: tournament._id, status: { $ne: 'rejected' } }),
    TeamModel.countDocuments({ tournament: tournament._id, status: 'approved' }),
  ]);

  res.status(200).json({
    success: true,
    message: 'Tournament updated successfully.',
    tournament: {
      ...tournament.toJSON(),
      registeredTeamsCount: teamCount,
      approvedTeamsCount: approvedCount,
    },
  });
});

export const generateBracket = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, 'Authentication required.');

  const { startDate, matchDurationMinutes, breakMinutes, venue, replaceExisting } = req.body;
  const result = await generateAndPersistBracket(req.params.id, req.user._id, {
    startDate,
    matchDurationMinutes,
    breakMinutes,
    venue,
    replaceExisting: Boolean(replaceExisting),
  });

  const [teamCount, approvedCount] = await Promise.all([
    TeamModel.countDocuments({ tournament: result.tournament._id, status: { $ne: 'rejected' } }),
    TeamModel.countDocuments({ tournament: result.tournament._id, status: 'approved' }),
  ]);

  res.status(201).json({
    success: true,
    message:
      result.plan.byeCount > 0
        ? `Generated ${result.matches.length} ${result.tournament.format} fixtures with ${result.plan.byeCount} bye assignment(s).`
        : `Generated ${result.matches.length} ${result.tournament.format} fixtures successfully.`,
    tournament: {
      ...result.tournament.toJSON(),
      registeredTeamsCount: teamCount,
      approvedTeamsCount: approvedCount,
    },
    matches: result.matches.map((m) => m.toJSON()),
    bracketSummary: {
      format: result.plan.format,
      teamCount: result.plan.teamCount,
      bracketSize: result.plan.bracketSize,
      totalRounds: result.plan.totalRounds,
      byeCount: result.plan.byeCount,
      byes: result.plan.byes,
      warnings: result.plan.conflicts.filter((c) => c.severity === 'warning'),
    },
  });
});

export const getTournamentStandings = asyncHandler(async (req: Request, res: Response) => {
  const tournament = await TournamentModel.findById(req.params.id).select(
    'name code format status byes bracketSize totalRounds'
  );
  if (!tournament) {
    throw new ApiError(404, 'Tournament not found.');
  }

  const [teams, matches] = await Promise.all([
    TeamModel.find({ tournament: tournament._id }).select(
      'name shortName department status wins draws losses'
    ),
    MatchModel.find({ tournament: tournament._id }).select(
      'code round roundNumber status winner teamA teamB scheduledStart venue'
    ),
  ]);

  const standings = computeRoundRobinStandings(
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
        teamId: m.teamA.team ? String(m.teamA.team) : null,
        score: m.teamA.score,
      },
      teamB: {
        teamId: m.teamB.team ? String(m.teamB.team) : null,
        score: m.teamB.score,
      },
    }))
  );

  res.status(200).json({
    success: true,
    format: tournament.format,
    standings,
    byes: tournament.byes ?? [],
    bracketSize: tournament.bracketSize ?? 0,
    totalRounds: tournament.totalRounds ?? 0,
  });
});

export const deleteTournament = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, 'Authentication required.');

  const tournament = await TournamentModel.findById(req.params.id);
  if (!tournament) {
    throw new ApiError(404, 'Tournament not found.');
  }

  if (String(tournament.organiser) !== String(req.user._id)) {
    throw new ApiError(403, 'Only the owning organiser can delete this tournament.');
  }

  await Promise.all([
    MatchModel.deleteMany({ tournament: tournament._id }),
    TeamModel.deleteMany({ tournament: tournament._id }),
    tournament.deleteOne(),
  ]);

  res.status(200).json({
    success: true,
    message: 'Tournament and related records deleted.',
  });
});
