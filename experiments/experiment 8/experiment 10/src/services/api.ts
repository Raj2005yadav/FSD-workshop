import type {
  ByeAssignment,
  LeaderboardEntry,
  Match,
  Prediction,
  RoundRobinStanding,
  ScheduleConflict,
  Sport,
  Team,
  TeamStatus,
  Tournament,
  TournamentFormat,
  TournamentStatus,
  User,
  UserRole,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '/api';
const GRAPHQL_URL =
  (import.meta.env.VITE_GRAPHQL_URL as string | undefined)?.replace(/\/$/, '') ||
  (API_BASE.startsWith('http') ? API_BASE.replace(/\/api$/, '/graphql') : '/graphql');

// SECURITY: Keep JWT strictly in JS memory — never store auth tokens in localStorage or sessionStorage.
let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.details = details;
  }
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiClientError(0, 'Unable to reach the BracketBuzz API server.');
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response
  }

  if (!res.ok) {
    throw new ApiClientError(
      res.status,
      (data.message as string) || `Request failed with status ${res.status}.`,
      data.details
    );
  }

  return data as T;
}

// ---------- Mappers from MongoDB API shapes to existing UI types ----------

function refId(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null) {
    const obj = val as Record<string, unknown>;
    return String(obj.id ?? obj._id ?? '');
  }
  return String(val);
}

function initialsOf(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? '')
      .join('') || 'BB'
  );
}

export function mapUser(raw: Record<string, unknown>): User {
  const name = String(raw.name || 'Student');
  return {
    id: refId(raw),
    name,
    email: String(raw.email || ''),
    rollNo: String(raw.rollNo || 'TBD'),
    branch: String(raw.branch || 'CSE – Data Science'),
    section: String(raw.section || 'CSE-DS-C'),
    semester: String(raw.semester || 'Semester III'),
    role: (raw.role as UserRole) || 'fan',
    avatarInitials: initialsOf(name),
    favoriteSport: (raw.favoriteSport as Sport) || 'Cricket',
    joinedAt: raw.createdAt ? String(raw.createdAt).slice(0, 10) : '',
  };
}

export function mapTournament(raw: Record<string, unknown>): Tournament {
  const org = raw.organiser as Record<string, unknown> | string | undefined;
  const rawByes = Array.isArray(raw.byes) ? (raw.byes as Array<Record<string, unknown>>) : [];
  const byes: ByeAssignment[] = rawByes.map((b) => ({
    teamId: refId(b.team ?? b.teamId),
    name: String(b.name || ''),
    shortName: String(b.shortName || ''),
    seed: Number(b.seed || 1),
    round: String(b.round || ''),
    targetMatchCode: String(b.targetMatchCode || ''),
  }));

  return {
    id: refId(raw),
    code: String(raw.code || ''),
    name: String(raw.name || ''),
    sport: (raw.sport as Sport) || 'Cricket',
    category: (raw.category as 'Sports' | 'Esports') || 'Sports',
    format: (raw.format as TournamentFormat) || 'Knockout',
    status: (raw.status as TournamentStatus) || 'upcoming',
    registrationStartDate: raw.registrationStartDate
      ? String(raw.registrationStartDate).slice(0, 10)
      : undefined,
    registrationEndDate: raw.registrationEndDate
      ? String(raw.registrationEndDate).slice(0, 10)
      : undefined,
    startDate: raw.startDate ? String(raw.startDate).slice(0, 10) : '',
    endDate: raw.endDate ? String(raw.endDate).slice(0, 10) : '',
    matchDurationMinutes: Number(raw.matchDurationMinutes || 60),
    breakMinutes: Number(raw.breakMinutes ?? 15),
    venue: String(raw.venue || ''),
    maxTeams: Number(raw.maxTeams || 8),
    registeredTeamsCount: Number(raw.registeredTeamsCount || 0),
    approvedTeamsCount:
      typeof raw.approvedTeamsCount === 'number' ? raw.approvedTeamsCount : undefined,
    organiserId: org ? refId(org) : undefined,
    organiserName:
      org && typeof org === 'object' ? String(org.name || 'Organiser') : 'Organiser',
    description: String(raw.description || ''),
    prizeNote: String(raw.prizeNote || ''),
    rules: Array.isArray(raw.rules) ? raw.rules.map(String) : [],
    featured: Boolean(raw.featured),
    championTeamId: raw.championTeam ? refId(raw.championTeam) : undefined,
    bracketGenerated: Boolean(raw.bracketGenerated),
    bracketSize: typeof raw.bracketSize === 'number' ? raw.bracketSize : undefined,
    totalRounds: typeof raw.totalRounds === 'number' ? raw.totalRounds : undefined,
    byes,
  };
}

export function mapTeam(raw: Record<string, unknown>): Team {
  const players = Array.isArray(raw.players)
    ? (raw.players as Array<Record<string, unknown>>).map((p, idx) => ({
        id: String(p._id ?? p.id ?? `p-${idx}`),
        name: String(p.name || ''),
        rollNo: String(p.rollNo || ''),
        position: String(p.position || 'Player'),
      }))
    : [];

  return {
    id: refId(raw),
    name: String(raw.name || ''),
    shortName: String(raw.shortName || ''),
    tournamentId: refId(raw.tournament),
    sport: (raw.sport as Sport) || 'Cricket',
    department: String(raw.department || ''),
    captainName: String(raw.captainName || ''),
    captainRollNo: String(raw.captainRollNo || ''),
    status: (raw.status as TeamStatus) || 'pending',
    seed: typeof raw.seed === 'number' ? raw.seed : undefined,
    players,
    wins: Number(raw.wins || 0),
    losses: Number(raw.losses || 0),
    draws: Number(raw.draws || 0),
    recentForm: Array.isArray(raw.recentForm)
      ? (raw.recentForm as Array<'W' | 'L' | 'D'>)
      : [],
    registeredAt: raw.createdAt ? String(raw.createdAt).slice(0, 10) : '',
  };
}

export function mapMatch(raw: Record<string, unknown>): Match {
  const teamA = (raw.teamA as Record<string, unknown>) || {};
  const teamB = (raw.teamB as Record<string, unknown>) || {};
  const startIso = raw.scheduledStart ? new Date(String(raw.scheduledStart)) : null;
  const scheduledDate =
    startIso && !Number.isNaN(startIso.getTime())
      ? startIso.toISOString().slice(0, 10)
      : '';
  const scheduledTime =
    startIso && !Number.isNaN(startIso.getTime())
      ? startIso.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      : '';
  const scorer = raw.scorer as Record<string, unknown> | undefined;

  return {
    id: refId(raw),
    code: String(raw.code || ''),
    tournamentId: refId(raw.tournament),
    sport: (raw.sport as Sport) || 'Cricket',
    round: (raw.round as Match['round']) || 'Quarterfinal',
    roundNumber: typeof raw.roundNumber === 'number' ? raw.roundNumber : undefined,
    bracketSlot: Number(raw.bracketSlot || 1),
    nextMatchId: raw.nextMatch ? refId(raw.nextMatch) : null,
    nextMatchSide: (raw.nextMatchSide as 'teamA' | 'teamB' | undefined) ?? undefined,
    teamA: {
      teamId: teamA.team ? refId(teamA.team) : null,
      name: String(teamA.name || 'TBD'),
      shortName: String(teamA.shortName || 'TBD'),
      score: Number(teamA.score || 0),
      subScore: teamA.subScore ? String(teamA.subScore) : '',
    },
    teamB: {
      teamId: teamB.team ? refId(teamB.team) : null,
      name: String(teamB.name || 'TBD'),
      shortName: String(teamB.shortName || 'TBD'),
      score: Number(teamB.score || 0),
      subScore: teamB.subScore ? String(teamB.subScore) : '',
    },
    status: (raw.status as Match['status']) || 'upcoming',
    winnerTeamId: raw.winner ? refId(raw.winner) : null,
    scheduledStartIso: startIso && !Number.isNaN(startIso.getTime()) ? startIso.toISOString() : undefined,
    scheduledDate,
    scheduledTime,
    durationMinutes: typeof raw.durationMinutes === 'number' ? raw.durationMinutes : 60,
    venue: String(raw.venue || ''),
    periodLabel: raw.periodLabel ? String(raw.periodLabel) : '',
    scoreSummary: raw.scoreSummary ? String(raw.scoreSummary) : '',
    scorerName: scorer && typeof scorer === 'object' ? String(scorer.name || '') : undefined,
    predictionPoints: Number(raw.predictionPoints || 20),
    resultVersion: typeof raw.resultVersion === 'number' ? raw.resultVersion : 0,
    correctionReason: raw.correctionReason ? String(raw.correctionReason) : undefined,
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : '',
  };
}

export function mapPrediction(raw: Record<string, unknown>): Prediction {
  return {
    id: refId(raw),
    userId: refId(raw.fan),
    matchId: refId(raw.match),
    tournamentId: refId(raw.tournament),
    predictedTeamId: refId(raw.selectedWinner),
    predictedTeamName: String(raw.selectedWinnerName || ''),
    submittedAt: raw.createdAt ? String(raw.createdAt) : '',
    outcome: (raw.outcome as Prediction['outcome']) || 'pending',
    pointsAwarded: Number(raw.points || 0),
  };
}

// ---------- Endpoint Methods ----------

export interface HealthResponse {
  success: boolean;
  database: 'connected' | 'disconnected';
  configured: boolean;
  message: string;
}

export async function checkHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE}/health`);
  const data = (await res.json()) as HealthResponse;
  return data;
}

export const authApi = {
  async bootstrapStatus(): Promise<{ hasOrganiser: boolean }> {
    return apiRequest<{ hasOrganiser: boolean }>('/auth/bootstrap-status');
  },
  async bootstrapOrganiser(body: {
    name: string;
    email: string;
    password: string;
    rollNo?: string;
    branch?: string;
    section?: string;
  }): Promise<{ token: string; user: User }> {
    const res = await apiRequest<{ token: string; user: Record<string, unknown> }>(
      '/auth/bootstrap-organiser',
      { method: 'POST', body: JSON.stringify(body) }
    );
    return { token: res.token, user: mapUser(res.user) };
  },
  async register(body: {
    name: string;
    email: string;
    password: string;
    rollNo?: string;
    branch?: string;
    section?: string;
    favoriteSport?: Sport;
  }): Promise<{ token: string; user: User }> {
    const res = await apiRequest<{ token: string; user: Record<string, unknown> }>(
      '/auth/register',
      { method: 'POST', body: JSON.stringify(body) }
    );
    return { token: res.token, user: mapUser(res.user) };
  },
  async login(email: string, password: string): Promise<{ token: string; user: User }> {
    const res = await apiRequest<{ token: string; user: Record<string, unknown> }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    return { token: res.token, user: mapUser(res.user) };
  },
  async me(): Promise<User> {
    const res = await apiRequest<{ user: Record<string, unknown> }>('/auth/me');
    return mapUser(res.user);
  },
  async updateMe(patch: {
    name?: string;
    branch?: string;
    section?: string;
    semester?: string;
    favoriteSport?: Sport;
  }): Promise<User> {
    const res = await apiRequest<{ user: Record<string, unknown> }>('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return mapUser(res.user);
  },
  async logout(): Promise<void> {
    await apiRequest('/auth/logout', { method: 'POST' });
  },
};

export const tournamentsApi = {
  async list(): Promise<Tournament[]> {
    const res = await apiRequest<{ tournaments: Array<Record<string, unknown>> }>('/tournaments');
    return res.tournaments.map(mapTournament);
  },
  async create(body: {
    name: string;
    sport: Sport;
    format: TournamentFormat;
    registrationStartDate?: string | null;
    registrationEndDate?: string | null;
    startDate: string;
    endDate: string;
    matchDurationMinutes?: number;
    breakMinutes?: number;
    venue: string;
    maxTeams: number;
    description?: string;
    prizeNote?: string;
    rules?: string[];
  }): Promise<Tournament> {
    const res = await apiRequest<{ tournament: Record<string, unknown> }>('/tournaments', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return mapTournament(res.tournament);
  },
  async update(
    id: string,
    patch: Partial<{
      name: string;
      sport: Sport;
      format: TournamentFormat;
      registrationStartDate: string | null;
      registrationEndDate: string | null;
      startDate: string;
      endDate: string;
      matchDurationMinutes: number;
      breakMinutes: number;
      venue: string;
      maxTeams: number;
      description: string;
      prizeNote: string;
      rules: string[];
      status: TournamentStatus;
    }>
  ): Promise<Tournament> {
    const res = await apiRequest<{ tournament: Record<string, unknown> }>(`/tournaments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return mapTournament(res.tournament);
  },
  async updateStatus(id: string, status: TournamentStatus): Promise<Tournament> {
    return this.update(id, { status });
  },
  async generateBracket(
    id: string,
    options: {
      startDate?: string;
      matchDurationMinutes?: number;
      breakMinutes?: number;
      venue?: string;
      replaceExisting?: boolean;
    } = {}
  ): Promise<{
    message: string;
    tournament: Tournament;
    matches: Match[];
    bracketSummary: {
      format: TournamentFormat;
      teamCount: number;
      bracketSize: number;
      totalRounds: number;
      byeCount: number;
      byes: ByeAssignment[];
      warnings: ScheduleConflict[];
    };
  }> {
    const res = await apiRequest<{
      message: string;
      tournament: Record<string, unknown>;
      matches: Array<Record<string, unknown>>;
      bracketSummary: {
        format: TournamentFormat;
        teamCount: number;
        bracketSize: number;
        totalRounds: number;
        byeCount: number;
        byes: Array<Record<string, unknown>>;
        warnings: ScheduleConflict[];
      };
    }>(`/tournaments/${id}/generate-bracket`, {
      method: 'POST',
      body: JSON.stringify(options),
    });
    return {
      message: res.message,
      tournament: mapTournament(res.tournament),
      matches: res.matches.map(mapMatch),
      bracketSummary: {
        ...res.bracketSummary,
        byes: (res.bracketSummary.byes || []).map((b) => ({
          teamId: refId(b.team ?? b.teamId),
          name: String(b.name || ''),
          shortName: String(b.shortName || ''),
          seed: Number(b.seed || 1),
          round: String(b.round || ''),
          targetMatchCode: String(b.targetMatchCode || ''),
        })),
      },
    };
  },
  async standings(id: string): Promise<{
    format: TournamentFormat;
    standings: RoundRobinStanding[];
    byes: ByeAssignment[];
    bracketSize: number;
    totalRounds: number;
  }> {
    const res = await apiRequest<{
      format: TournamentFormat;
      standings: RoundRobinStanding[];
      byes: Array<Record<string, unknown>>;
      bracketSize: number;
      totalRounds: number;
    }>(`/tournaments/${id}/standings`);
    return {
      format: res.format,
      standings: res.standings,
      bracketSize: res.bracketSize,
      totalRounds: res.totalRounds,
      byes: (res.byes || []).map((b) => ({
        teamId: refId(b.team ?? b.teamId),
        name: String(b.name || ''),
        shortName: String(b.shortName || ''),
        seed: Number(b.seed || 1),
        round: String(b.round || ''),
        targetMatchCode: String(b.targetMatchCode || ''),
      })),
    };
  },
};

export const teamsApi = {
  async list(): Promise<Team[]> {
    const res = await apiRequest<{ teams: Array<Record<string, unknown>> }>('/teams');
    return res.teams.map(mapTeam);
  },
  async register(body: {
    name: string;
    shortName: string;
    tournamentId: string;
    department: string;
    captainName: string;
    captainRollNo: string;
    players: Array<{ name: string; rollNo: string; position: string }>;
  }): Promise<Team> {
    const res = await apiRequest<{ team: Record<string, unknown> }>('/teams', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return mapTeam(res.team);
  },
  async updateStatus(id: string, status: 'pending' | 'approved' | 'rejected'): Promise<Team> {
    const res = await apiRequest<{ team: Record<string, unknown> }>(`/teams/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return mapTeam(res.team);
  },
  async withdraw(id: string): Promise<{
    walkoverApplied: boolean;
    message: string;
    preservedCompletedMatches: number;
    team: Team;
  }> {
    const res = await apiRequest<{
      walkoverApplied: boolean;
      message: string;
      preservedCompletedMatches: number;
      team: Record<string, unknown>;
    }>(`/teams/${id}/withdraw`, { method: 'POST' });
    return {
      walkoverApplied: res.walkoverApplied,
      message: res.message,
      preservedCompletedMatches: res.preservedCompletedMatches || 0,
      team: mapTeam(res.team),
    };
  },
};

export const matchesApi = {
  async list(): Promise<Match[]> {
    const res = await apiRequest<{ matches: Array<Record<string, unknown>> }>('/matches');
    return res.matches.map(mapMatch);
  },
  async checkConflicts(body: {
    teamAId?: string | null;
    teamBId?: string | null;
    scheduledStart: string;
    durationMinutes?: number;
    venue: string;
    excludeMatchId?: string;
  }): Promise<{ hasConflict: boolean; hasWarning: boolean; conflicts: ScheduleConflict[] }> {
    return apiRequest('/matches/check-conflicts', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  async updateSchedule(
    id: string,
    patch: { scheduledStart?: string; durationMinutes?: number; venue?: string }
  ): Promise<{ match: Match; warnings: ScheduleConflict[] }> {
    const res = await apiRequest<{
      match: Record<string, unknown>;
      warnings: ScheduleConflict[];
    }>(`/matches/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return { match: mapMatch(res.match), warnings: res.warnings || [] };
  },
  async updateScore(
    id: string,
    patch: {
      scoreA?: number;
      scoreB?: number;
      subScoreA?: string;
      subScoreB?: string;
      periodLabel?: string;
      scoreSummary?: string;
      status?: 'upcoming' | 'live';
    }
  ): Promise<Match> {
    const res = await apiRequest<{ match: Record<string, unknown> }>(`/matches/${id}/score`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return mapMatch(res.match);
  },
  async complete(
    id: string,
    winnerTeamId: string,
    summary?: string,
    scores?: { scoreA?: number; scoreB?: number }
  ): Promise<Match> {
    const res = await apiRequest<{ match: Record<string, unknown> }>(`/matches/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify({
        winnerTeamId,
        summary,
        ...(scores?.scoreA !== undefined ? { scoreA: scores.scoreA } : {}),
        ...(scores?.scoreB !== undefined ? { scoreB: scores.scoreB } : {}),
      }),
    });
    return mapMatch(res.match);
  },
  async walkover(id: string, advancingTeamId: string, reason?: string): Promise<Match> {
    const res = await apiRequest<{ match: Record<string, unknown> }>(`/matches/${id}/walkover`, {
      method: 'POST',
      body: JSON.stringify({ advancingTeamId, reason }),
    });
    return mapMatch(res.match);
  },
  async correctResult(
    id: string,
    body: {
      winnerTeamId: string;
      reason: string;
      scoreA?: number;
      scoreB?: number;
      summary?: string;
    }
  ): Promise<{
    message: string;
    match: Match;
    nextMatch: Match | null;
    settlement: { total: number; updated: number; wonCount: number; lostCount: number };
  }> {
    const res = await apiRequest<{
      message: string;
      match: Record<string, unknown>;
      nextMatch: Record<string, unknown> | null;
      settlement: { total: number; updated: number; wonCount: number; lostCount: number };
    }>(`/matches/${id}/correct`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    return {
      message: res.message,
      match: mapMatch(res.match),
      nextMatch: res.nextMatch ? mapMatch(res.nextMatch) : null,
      settlement: res.settlement,
    };
  },
};

export interface MatchPredictionSummary {
  matchId: string;
  locked: boolean;
  totalPredictions: number;
  breakdownHidden: boolean;
  teamACount?: number;
  teamBCount?: number;
  message?: string;
}

export const predictionsApi = {
  async place(matchId: string, selectedWinnerId: string): Promise<Prediction> {
    const res = await apiRequest<{ prediction: Record<string, unknown> }>('/predictions', {
      method: 'POST',
      body: JSON.stringify({ matchId, selectedWinnerId }),
    });
    return mapPrediction(res.prediction);
  },
  async update(predictionId: string, selectedWinnerId: string): Promise<Prediction> {
    const res = await apiRequest<{ prediction: Record<string, unknown> }>(
      `/predictions/${predictionId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ selectedWinnerId }),
      }
    );
    return mapPrediction(res.prediction);
  },
  async matchSummary(matchId: string): Promise<MatchPredictionSummary> {
    return apiRequest<MatchPredictionSummary>(`/predictions/match/${matchId}/summary`);
  },
  async mine(): Promise<Prediction[]> {
    const res = await apiRequest<{ predictions: Array<Record<string, unknown>> }>(
      '/predictions/me'
    );
    return res.predictions.map(mapPrediction);
  },
  async leaderboard(): Promise<LeaderboardEntry[]> {
    const res = await apiRequest<{ leaderboard: LeaderboardEntry[] }>('/predictions/leaderboard');
    return res.leaderboard;
  },
  async leaderboardWithMeta(): Promise<{ leaderboard: LeaderboardEntry[]; rankingRule: string }> {
    const res = await apiRequest<{ leaderboard: LeaderboardEntry[]; rankingRule?: string }>(
      '/predictions/leaderboard'
    );
    return {
      leaderboard: res.leaderboard,
      rankingRule:
        res.rankingRule ||
        'Standard competition ranking (ties share rank, e.g. 1, 2, 2, 4): Total Points (desc) → Correct Picks (desc) → Accuracy % (desc).',
    };
  },
};

export async function graphqlRequest<T>(
  query: string,
  variables?: Record<string, unknown>
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  let res: Response;
  try {
    res = await fetch(GRAPHQL_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query, variables }),
    });
  } catch {
    throw new ApiClientError(0, 'Unable to reach the BracketBuzz GraphQL endpoint.');
  }

  const json = (await res.json()) as {
    data?: T;
    errors?: Array<{ message?: string; extensions?: { code?: string } }>;
  };

  if (!res.ok || (json.errors && json.errors.length > 0)) {
    throw new ApiClientError(
      res.ok ? 400 : res.status,
      json.errors?.[0]?.message || `GraphQL request failed (${res.status}).`,
      json.errors
    );
  }

  if (!json.data) {
    throw new ApiClientError(500, 'GraphQL response returned no data.');
  }

  return json.data;
}

export interface GraphQLStatsResult {
  stats: {
    totalTournaments: number;
    liveTournaments: number;
    completedTournaments: number;
    totalTeams: number;
    totalMatches: number;
    predictions: {
      totalPicks: number;
      correctPicks: number;
      avgAccuracy: number;
    };
    matchesBySport: Array<{ sport: string; completed: number; active: number }>;
    teamsByCategory: Array<{ name: string; value: number }>;
    teamForm: Array<{
      id: string;
      name: string;
      shortName: string;
      sport: string;
      department: string;
      wins: number;
      losses: number;
      draws: number;
      winRate: number;
      recentForm: Array<'W' | 'L' | 'D'>;
    }>;
  };
}

export interface GraphQLHallOfFameResult {
  hallOfFame: {
    champions: Array<{
      id: string;
      year: number;
      tournamentName: string;
      sport: string;
      format: string;
      championTeam: string;
      runnerUpTeam: string;
      captain: string;
      department: string;
      finalScore: string;
      completedAt: string;
    }>;
    records: Array<{
      id: string;
      title: string;
      holder: string;
      department: string;
      sport: string;
      value: string;
      year: number;
    }>;
  };
}

export const graphqlApi = {
  stats(topTeamsLimit = 24): Promise<GraphQLStatsResult> {
    return graphqlRequest<GraphQLStatsResult>(
      `query StatsOverview($topTeamsLimit: Int) {
        stats(topTeamsLimit: $topTeamsLimit) {
          totalTournaments
          liveTournaments
          completedTournaments
          totalTeams
          totalMatches
          predictions { totalPicks correctPicks avgAccuracy }
          matchesBySport { sport completed active }
          teamsByCategory { name value }
          teamForm { id name shortName sport department wins losses draws winRate recentForm }
        }
      }`,
      { topTeamsLimit }
    );
  },
  hallOfFame(sport?: string, limit = 20): Promise<GraphQLHallOfFameResult> {
    return graphqlRequest<GraphQLHallOfFameResult>(
      `query HallOfFame($sport: String, $limit: Int) {
        hallOfFame(sport: $sport, limit: $limit) {
          champions {
            id year tournamentName sport format championTeam runnerUpTeam captain department finalScore completedAt
          }
          records {
            id title holder department sport value year
          }
        }
      }`,
      { sport: sport && sport !== 'All' ? sport : undefined, limit }
    );
  },
};
