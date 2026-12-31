import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEMO_USERS,
  INITIAL_LEADERBOARD,
  INITIAL_MATCHES,
  INITIAL_PREDICTIONS,
  INITIAL_TEAMS,
  INITIAL_TOURNAMENTS,
} from '../data/mockData';
import {
  ApiClientError,
  authApi,
  checkHealth,
  getAccessToken,
  mapMatch,
  matchesApi,
  predictionsApi,
  setAccessToken,
  teamsApi,
  tournamentsApi,
} from '../services/api';
import {
  connectSocket,
  disconnectSocket,
  type BracketUpdatedEvent,
  type LeaderboardUpdatedEvent,
  type MatchLockedEvent,
  type PredictionSettledEvent,
  type ResultConfirmedEvent,
  type ScoreUpdatedEvent,
} from '../services/socket';
import type {
  LeaderboardEntry,
  Match,
  MatchStatus,
  Player,
  Prediction,
  SocketStatus,
  Sport,
  Team,
  TeamStatus,
  ToastMessage,
  Tournament,
  TournamentFormat,
  TournamentStatus,
  User,
  UserRole,
} from '../types';

export interface CreateTournamentInput {
  name: string;
  sport: Sport;
  category: 'Sports' | 'Esports';
  format: TournamentFormat;
  registrationStartDate?: string | null;
  registrationEndDate?: string | null;
  startDate: string;
  endDate: string;
  matchDurationMinutes?: number;
  breakMinutes?: number;
  venue: string;
  maxTeams: number;
  description: string;
  prizeNote: string;
  rules?: string[];
}

export interface RegisterTeamInput {
  name: string;
  shortName: string;
  tournamentId: string;
  department: string;
  captainName: string;
  captainRollNo: string;
  players: Omit<Player, 'id'>[];
}

export interface ActionResult {
  ok: boolean;
  reason?: string;
}

interface AppContextValue {
  dbConnected: boolean | null;
  dbMessage: string;
  isLoadingData: boolean;
  socketStatus: SocketStatus;
  viewerCount: number;
  lastLiveUpdate: string | null;
  rankingRule: string;
  currentRole: UserRole;
  currentUser: User;
  isSignedIn: boolean;
  tournaments: Tournament[];
  teams: Team[];
  matches: Match[];
  predictions: Prediction[];
  leaderboard: LeaderboardEntry[];
  toasts: ToastMessage[];
  refreshConnectionAndData: () => Promise<void>;
  switchDemoRole: (role: UserRole) => void;
  loginWithApi: (email: string, password: string) => Promise<ActionResult & { user?: User }>;
  registerWithApi: (input: {
    name: string;
    email: string;
    password: string;
    rollNo: string;
    branch: string;
    section: string;
    favoriteSport: Sport;
  }) => Promise<ActionResult & { user?: User }>;
  bootstrapOrganiserWithApi: (input: {
    name: string;
    email: string;
    password: string;
    rollNo?: string;
  }) => Promise<ActionResult & { user?: User }>;
  logout: () => Promise<void>;
  updateProfile: (
    patch: Partial<Pick<User, 'name' | 'branch' | 'section' | 'semester' | 'favoriteSport'>>
  ) => Promise<ActionResult>;
  createTournament: (input: CreateTournamentInput) => Promise<ActionResult & { tournament?: Tournament }>;
  updateTournament: (
    id: string,
    patch: Partial<Omit<CreateTournamentInput, 'category'>> & { status?: TournamentStatus }
  ) => Promise<ActionResult & { tournament?: Tournament }>;
  updateTournamentStatus: (id: string, status: TournamentStatus) => Promise<ActionResult>;
  generateBracket: (
    id: string,
    options?: {
      startDate?: string;
      matchDurationMinutes?: number;
      breakMinutes?: number;
      venue?: string;
      replaceExisting?: boolean;
    }
  ) => Promise<ActionResult & { message?: string; byeCount?: number; matchCount?: number }>;
  registerTeam: (input: RegisterTeamInput) => Promise<ActionResult & { team?: Team }>;
  updateTeamStatus: (teamId: string, status: TeamStatus) => Promise<ActionResult>;
  withdrawTeamWithWalkover: (teamId: string) => Promise<ActionResult>;
  updateMatchSchedule: (
    matchId: string,
    patch: { scheduledStart?: string; durationMinutes?: number; venue?: string }
  ) => Promise<ActionResult>;
  updateMatchScore: (
    matchId: string,
    patch: {
      scoreA: number;
      scoreB: number;
      subScoreA?: string;
      subScoreB?: string;
      periodLabel?: string;
      scoreSummary?: string;
      status?: MatchStatus;
    }
  ) => Promise<ActionResult>;
  completeMatch: (
    matchId: string,
    winnerTeamId: string,
    summary?: string,
    scores?: { scoreA?: number; scoreB?: number }
  ) => Promise<ActionResult>;
  recordWalkover: (matchId: string, advancingTeamId: string, reason?: string) => Promise<ActionResult>;
  correctMatchResult: (
    matchId: string,
    input: {
      winnerTeamId: string;
      reason: string;
      scoreA?: number;
      scoreB?: number;
      summary?: string;
    }
  ) => Promise<ActionResult>;
  submitPrediction: (matchId: string, predictedTeamId: string) => Promise<ActionResult>;
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  resetDemoData: () => void;
}

const GUEST_USER: User = {
  id: 'guest',
  name: 'Guest Visitor',
  email: '',
  rollNo: '—',
  branch: 'ABES Engineering College',
  section: 'Not signed in',
  semester: 'Live MongoDB API',
  role: 'fan',
  avatarInitials: 'GV',
  favoriteSport: 'Cricket',
  joinedAt: '',
};

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dbConnected, setDbConnected] = useState<boolean | null>(null);
  const [dbMessage, setDbMessage] = useState<string>('Checking MongoDB connection…');
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);
  const [socketStatus, setSocketStatus] = useState<SocketStatus>('disconnected');
  const [viewerCount, setViewerCount] = useState<number>(0);
  const [lastLiveUpdate, setLastLiveUpdate] = useState<string | null>(null);
  const [rankingRule, setRankingRule] = useState<string>(
    'Standard competition ranking (ties share rank, e.g. 1, 2, 2, 4): Total Points (desc) → Correct Picks (desc) → Accuracy % on settled picks (desc).'
  );
  const [socketEpoch, setSocketEpoch] = useState<number>(0);
  const hasConnectedOnceRef = useRef<boolean>(false);

  const [currentUser, setCurrentUser] = useState<User>(GUEST_USER);
  const [isSignedIn, setIsSignedIn] = useState<boolean>(false);

  // Read-only preview fallback ONLY displayed when MongoDB is disconnected so the UI remains inspectable.
  // Mutations ALWAYS go through the Express + MongoDB API and never fake success.
  const [tournaments, setTournaments] = useState<Tournament[]>(INITIAL_TOURNAMENTS);
  const [teams, setTeams] = useState<Team[]>(INITIAL_TEAMS);
  const [matches, setMatches] = useState<Match[]>(INITIAL_MATCHES);
  const [predictions, setPredictions] = useState<Prediction[]>(INITIAL_PREDICTIONS);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(INITIAL_LEADERBOARD);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const reportApiError = useCallback(
    (err: unknown, fallback: string) => {
      const msg = err instanceof ApiClientError ? err.message : fallback;
      addToast({ title: 'Request failed', description: msg, variant: 'error' });
      return msg;
    },
    [addToast]
  );

  const loadDatabaseCollections = useCallback(async (signedIn: boolean) => {
    const [tourList, teamList, matchList, lbMeta] = await Promise.all([
      tournamentsApi.list(),
      teamsApi.list(),
      matchesApi.list(),
      predictionsApi.leaderboardWithMeta(),
    ]);
    setTournaments(tourList);
    setTeams(teamList);
    setMatches(matchList);
    setLeaderboard(lbMeta.leaderboard);
    setRankingRule(lbMeta.rankingRule);

    if (signedIn) {
      const myPreds = await predictionsApi.mine();
      setPredictions(myPreds);
    } else {
      setPredictions([]);
    }
  }, []);

  const refreshConnectionAndData = useCallback(async () => {
    setIsLoadingData(true);
    try {
      const health = await checkHealth();
      setDbConnected(health.database === 'connected');
      setDbMessage(health.message);
      if (health.database === 'connected') {
        await loadDatabaseCollections(isSignedIn);
      }
    } catch {
      setDbConnected(false);
      setDbMessage('Unable to reach the Express backend API (/api/health).');
    } finally {
      setIsLoadingData(false);
    }
  }, [isSignedIn, loadDatabaseCollections]);

  useEffect(() => {
    void refreshConnectionAndData();
  }, []);

  // Real-time Socket.io lifecycle synced with DB status & in-memory JWT token
  useEffect(() => {
    if (dbConnected !== true) {
      disconnectSocket();
      setSocketStatus('disconnected');
      setViewerCount(0);
      return;
    }

    const token = isSignedIn ? getAccessToken() : null;
    const sock = connectSocket(token, (status) => {
      setSocketStatus(status);
    });

    const handleReady = (meta: { viewerCount?: number }) => {
      if (typeof meta?.viewerCount === 'number') setViewerCount(meta.viewerCount);
      if (hasConnectedOnceRef.current) {
        // Reconnect recovery: pull fresh authoritative state from MongoDB
        void loadDatabaseCollections(isSignedIn);
      } else {
        hasConnectedOnceRef.current = true;
      }
    };

    const handlePresence = (payload: { viewerCount?: number }) => {
      if (typeof payload?.viewerCount === 'number') setViewerCount(payload.viewerCount);
    };

    const handleScoreUpdated = (payload: ScoreUpdatedEvent) => {
      if (!payload?.match) return;
      const incoming = mapMatch(payload.match);
      setMatches((prev) => {
        const exists = prev.some((m) => m.id === incoming.id);
        return exists ? prev.map((m) => (m.id === incoming.id ? incoming : m)) : [...prev, incoming];
      });
      setLastLiveUpdate(payload.updatedAt || new Date().toISOString());
    };

    const handleMatchLocked = (payload: MatchLockedEvent) => {
      setMatches((prev) =>
        prev.map((m) =>
          m.id === payload.matchId
            ? { ...m, status: (payload.status as MatchStatus) || 'live' }
            : m
        )
      );
      setLastLiveUpdate(payload.lockedAt || new Date().toISOString());
    };

    const handleResultConfirmed = (payload: ResultConfirmedEvent) => {
      if (payload?.match) {
        const incoming = mapMatch(payload.match);
        setMatches((prev) =>
          prev.some((m) => m.id === incoming.id)
            ? prev.map((m) => (m.id === incoming.id ? incoming : m))
            : [...prev, incoming]
        );
      }
      if (payload?.nextMatch) {
        const nextIncoming = mapMatch(payload.nextMatch);
        setMatches((prev) =>
          prev.some((m) => m.id === nextIncoming.id)
            ? prev.map((m) => (m.id === nextIncoming.id ? nextIncoming : m))
            : [...prev, nextIncoming]
        );
      }
      setLastLiveUpdate(payload.updatedAt || new Date().toISOString());
      // Refresh authoritative standings, team records, champion, and leaderboard
      void loadDatabaseCollections(isSignedIn);
    };

    const handleBracketUpdated = (payload: BracketUpdatedEvent) => {
      setLastLiveUpdate(payload.updatedAt || new Date().toISOString());
      void loadDatabaseCollections(isSignedIn);
    };

    const handleLeaderboardUpdated = (payload: LeaderboardUpdatedEvent) => {
      setLastLiveUpdate(payload.updatedAt || new Date().toISOString());
      void predictionsApi.leaderboardWithMeta().then((meta) => {
        setLeaderboard(meta.leaderboard);
        setRankingRule(meta.rankingRule);
      });
    };

    const handlePredictionSettled = (payload: PredictionSettledEvent) => {
      setPredictions((prev) =>
        prev.map((p) =>
          p.id === payload.predictionId
            ? { ...p, outcome: payload.outcome, pointsAwarded: payload.points }
            : p
        )
      );
      addToast({
        title: payload.corrected
          ? `Prediction recalculated (${payload.matchCode})`
          : `Prediction settled (${payload.matchCode})`,
        description:
          payload.outcome === 'won'
            ? `Correct pick! Earned +${payload.points} pts.`
            : 'Match result finalized. Earned 0 pts.',
        variant: payload.outcome === 'won' ? 'success' : 'info',
      });
    };

    const handleUnauthorized = (payload: { message?: string }) => {
      addToast({
        title: 'Action rejected',
        description: payload?.message || 'Unauthorized real-time command.',
        variant: 'error',
      });
    };

    sock.on('connection:ready', handleReady);
    sock.on('presence:count', handlePresence);
    sock.on('match:score_updated', handleScoreUpdated);
    sock.on('match:locked', handleMatchLocked);
    sock.on('match:result_confirmed', handleResultConfirmed);
    sock.on('bracket:updated', handleBracketUpdated);
    sock.on('leaderboard:updated', handleLeaderboardUpdated);
    sock.on('prediction:settled', handlePredictionSettled);
    sock.on('error:unauthorized', handleUnauthorized);

    return () => {
      sock.off('connection:ready', handleReady);
      sock.off('presence:count', handlePresence);
      sock.off('match:score_updated', handleScoreUpdated);
      sock.off('match:locked', handleMatchLocked);
      sock.off('match:result_confirmed', handleResultConfirmed);
      sock.off('bracket:updated', handleBracketUpdated);
      sock.off('leaderboard:updated', handleLeaderboardUpdated);
      sock.off('prediction:settled', handlePredictionSettled);
      sock.off('error:unauthorized', handleUnauthorized);
    };
  }, [dbConnected, isSignedIn, socketEpoch, loadDatabaseCollections, addToast]);

  const switchDemoRole = useCallback(
    (_role: UserRole) => {
      addToast({
        title: 'Server-verified roles active',
        description:
          'Roles come from MongoDB and cannot be switched from the browser. Sign in with an account assigned that role.',
        variant: 'info',
      });
    },
    [addToast]
  );

  const loginWithApi: AppContextValue['loginWithApi'] = useCallback(
    async (email, password) => {
      try {
        const { token, user } = await authApi.login(email, password);
        setAccessToken(token);
        setCurrentUser(user);
        setIsSignedIn(true);
        setDbConnected(true);
        setSocketEpoch((e) => e + 1);
        await loadDatabaseCollections(true);
        addToast({
          title: `Welcome back, ${user.name}`,
          description: `Authenticated via JWT as ${user.role}.`,
          variant: 'success',
        });
        return { ok: true, user };
      } catch (err) {
        const reason = reportApiError(err, 'Unable to sign in.');
        return { ok: false, reason };
      }
    },
    [loadDatabaseCollections, addToast, reportApiError]
  );

  const registerWithApi: AppContextValue['registerWithApi'] = useCallback(
    async (input) => {
      try {
        const { token, user } = await authApi.register(input);
        setAccessToken(token);
        setCurrentUser(user);
        setIsSignedIn(true);
        setDbConnected(true);
        setSocketEpoch((e) => e + 1);
        await loadDatabaseCollections(true);
        addToast({
          title: 'Account created in MongoDB',
          description: `Signed in as ${user.name} (role: ${user.role}).`,
          variant: 'success',
        });
        return { ok: true, user };
      } catch (err) {
        const reason = reportApiError(err, 'Registration failed.');
        return { ok: false, reason };
      }
    },
    [loadDatabaseCollections, addToast, reportApiError]
  );

  const bootstrapOrganiserWithApi: AppContextValue['bootstrapOrganiserWithApi'] = useCallback(
    async (input) => {
      try {
        const { token, user } = await authApi.bootstrapOrganiser(input);
        setAccessToken(token);
        setCurrentUser(user);
        setIsSignedIn(true);
        setDbConnected(true);
        setSocketEpoch((e) => e + 1);
        await loadDatabaseCollections(true);
        addToast({
          title: 'Initial organiser account created',
          description: `Signed in as ${user.name}. One-time setup is now locked.`,
          variant: 'success',
        });
        return { ok: true, user };
      } catch (err) {
        const reason = reportApiError(err, 'Unable to create initial organiser account.');
        return { ok: false, reason };
      }
    },
    [loadDatabaseCollections, addToast, reportApiError]
  );

  const logout = useCallback(async () => {
    try {
      if (isSignedIn && dbConnected) {
        await authApi.logout();
      }
    } catch {
      // Proceed clearing in-memory token regardless of network error
    } finally {
      setAccessToken(null);
      setIsSignedIn(false);
      setCurrentUser(GUEST_USER);
      setPredictions([]);
      setSocketEpoch((e) => e + 1);
      addToast({ title: 'Signed out', description: 'Access token cleared from memory.', variant: 'info' });
    }
  }, [isSignedIn, dbConnected, addToast]);

  const updateProfile: AppContextValue['updateProfile'] = useCallback(
    async (patch) => {
      try {
        const user = await authApi.updateMe(patch);
        setCurrentUser(user);
        addToast({ title: 'Profile updated', description: 'Saved to MongoDB.', variant: 'success' });
        return { ok: true };
      } catch (err) {
        const reason = reportApiError(err, 'Failed to update profile.');
        return { ok: false, reason };
      }
    },
    [addToast, reportApiError]
  );

  const createTournament: AppContextValue['createTournament'] = useCallback(
    async (input) => {
      try {
        const created = await tournamentsApi.create({
          name: input.name,
          sport: input.sport,
          format: input.format,
          registrationStartDate: input.registrationStartDate || null,
          registrationEndDate: input.registrationEndDate || null,
          startDate: input.startDate,
          endDate: input.endDate,
          matchDurationMinutes: input.matchDurationMinutes,
          breakMinutes: input.breakMinutes,
          venue: input.venue,
          maxTeams: input.maxTeams,
          description: input.description,
          prizeNote: input.prizeNote,
          rules: input.rules,
        });
        await loadDatabaseCollections(isSignedIn);
        addToast({
          title: 'Tournament saved',
          description: `${created.name} created in MongoDB.`,
          variant: 'success',
        });
        return { ok: true, tournament: created };
      } catch (err) {
        const reason = reportApiError(err, 'Could not create tournament.');
        return { ok: false, reason };
      }
    },
    [isSignedIn, loadDatabaseCollections, addToast, reportApiError]
  );

  const updateTournament: AppContextValue['updateTournament'] = useCallback(
    async (id, patch) => {
      try {
        const updated = await tournamentsApi.update(id, patch);
        await loadDatabaseCollections(isSignedIn);
        addToast({
          title: 'Tournament updated',
          description: `${updated.name} saved in MongoDB.`,
          variant: 'success',
        });
        return { ok: true, tournament: updated };
      } catch (err) {
        const reason = reportApiError(err, 'Could not update tournament.');
        return { ok: false, reason };
      }
    },
    [isSignedIn, loadDatabaseCollections, addToast, reportApiError]
  );

  const updateTournamentStatus: AppContextValue['updateTournamentStatus'] = useCallback(
    async (id, status) => {
      const res = await updateTournament(id, { status });
      return { ok: res.ok, reason: res.reason };
    },
    [updateTournament]
  );

  const generateBracket: AppContextValue['generateBracket'] = useCallback(
    async (id, options = {}) => {
      try {
        const res = await tournamentsApi.generateBracket(id, options);
        await loadDatabaseCollections(isSignedIn);
        addToast({
          title: 'Bracket generated',
          description: res.message,
          variant: 'success',
        });
        return {
          ok: true,
          message: res.message,
          byeCount: res.bracketSummary.byeCount,
          matchCount: res.matches.length,
        };
      } catch (err) {
        const reason = reportApiError(err, 'Could not generate bracket.');
        return { ok: false, reason };
      }
    },
    [isSignedIn, loadDatabaseCollections, addToast, reportApiError]
  );

  const registerTeam: AppContextValue['registerTeam'] = useCallback(
    async (input) => {
      try {
        const created = await teamsApi.register(input);
        await loadDatabaseCollections(isSignedIn);
        addToast({
          title: 'Team registered',
          description: `${created.name} saved to MongoDB (${created.status}).`,
          variant: 'success',
        });
        return { ok: true, team: created };
      } catch (err) {
        const reason = reportApiError(err, 'Could not register team.');
        return { ok: false, reason };
      }
    },
    [isSignedIn, loadDatabaseCollections, addToast, reportApiError]
  );

  const withdrawTeamWithWalkover: AppContextValue['withdrawTeamWithWalkover'] = useCallback(
    async (teamId) => {
      try {
        const res = await teamsApi.withdraw(teamId);
        await loadDatabaseCollections(isSignedIn);
        addToast({
          title: 'Team withdrawn',
          description: res.message,
          variant: 'warning',
        });
        return { ok: true };
      } catch (err) {
        const reason = reportApiError(err, 'Could not withdraw team.');
        return { ok: false, reason };
      }
    },
    [isSignedIn, loadDatabaseCollections, addToast, reportApiError]
  );

  const updateTeamStatus: AppContextValue['updateTeamStatus'] = useCallback(
    async (teamId, status) => {
      if (status === 'withdrawn') {
        return withdrawTeamWithWalkover(teamId);
      }
      try {
        const updated = await teamsApi.updateStatus(teamId, status);
        await loadDatabaseCollections(isSignedIn);
        addToast({
          title: 'Team status updated',
          description: `${updated.name} marked as ${status}.`,
          variant: 'success',
        });
        return { ok: true };
      } catch (err) {
        const reason = reportApiError(err, 'Could not update team status.');
        return { ok: false, reason };
      }
    },
    [isSignedIn, loadDatabaseCollections, withdrawTeamWithWalkover, addToast, reportApiError]
  );

  const updateMatchSchedule: AppContextValue['updateMatchSchedule'] = useCallback(
    async (matchId, patch) => {
      try {
        const res = await matchesApi.updateSchedule(matchId, patch);
        await loadDatabaseCollections(isSignedIn);
        addToast({
          title: 'Schedule updated',
          description:
            res.warnings.length > 0
              ? `Saved with warning: ${res.warnings[0].message}`
              : `${res.match.code} rescheduled with zero conflicts.`,
          variant: res.warnings.length > 0 ? 'warning' : 'success',
        });
        return { ok: true };
      } catch (err) {
        const reason = reportApiError(err, 'Could not update match schedule.');
        return { ok: false, reason };
      }
    },
    [isSignedIn, loadDatabaseCollections, addToast, reportApiError]
  );

  const updateMatchScore: AppContextValue['updateMatchScore'] = useCallback(
    async (matchId, patch) => {
      try {
        const updated = await matchesApi.updateScore(matchId, {
          scoreA: patch.scoreA,
          scoreB: patch.scoreB,
          subScoreA: patch.subScoreA,
          subScoreB: patch.subScoreB,
          periodLabel: patch.periodLabel,
          scoreSummary: patch.scoreSummary,
          status:
            patch.status === 'live' || patch.status === 'upcoming' ? patch.status : undefined,
        });
        setMatches((prev) => prev.map((m) => (m.id === matchId ? updated : m)));
        addToast({
          title: 'Score saved',
          description: 'Live match score updated in MongoDB.',
          variant: 'success',
        });
        return { ok: true };
      } catch (err) {
        const reason = reportApiError(err, 'Could not update match score.');
        return { ok: false, reason };
      }
    },
    [addToast, reportApiError]
  );

  const completeMatch: AppContextValue['completeMatch'] = useCallback(
    async (matchId, winnerTeamId, summary, scores) => {
      try {
        await matchesApi.complete(matchId, winnerTeamId, summary, scores);
        await loadDatabaseCollections(isSignedIn);
        addToast({
          title: 'Match finalized',
          description: 'Winner advanced and predictions settled in MongoDB.',
          variant: 'success',
        });
        return { ok: true };
      } catch (err) {
        const reason = reportApiError(err, 'Could not finalize match.');
        return { ok: false, reason };
      }
    },
    [isSignedIn, loadDatabaseCollections, addToast, reportApiError]
  );

  const recordWalkover: AppContextValue['recordWalkover'] = useCallback(
    async (matchId, advancingTeamId, reason) => {
      try {
        await matchesApi.walkover(matchId, advancingTeamId, reason);
        await loadDatabaseCollections(isSignedIn);
        addToast({
          title: 'Walkover recorded',
          description: 'Bracket updated in MongoDB.',
          variant: 'warning',
        });
        return { ok: true };
      } catch (err) {
        const errMsg = reportApiError(err, 'Could not record walkover.');
        return { ok: false, reason: errMsg };
      }
    },
    [isSignedIn, loadDatabaseCollections, addToast, reportApiError]
  );

  const correctMatchResult: AppContextValue['correctMatchResult'] = useCallback(
    async (matchId, input) => {
      try {
        const res = await matchesApi.correctResult(matchId, input);
        await loadDatabaseCollections(isSignedIn);
        addToast({
          title: 'Result corrected',
          description: res.message,
          variant: 'warning',
        });
        return { ok: true };
      } catch (err) {
        const errMsg = reportApiError(err, 'Could not correct match result.');
        return { ok: false, reason: errMsg };
      }
    },
    [isSignedIn, loadDatabaseCollections, addToast, reportApiError]
  );

  const submitPrediction: AppContextValue['submitPrediction'] = useCallback(
    async (matchId, predictedTeamId) => {
      try {
        const existing = predictions.find((p) => p.matchId === matchId && p.outcome === 'pending');
        const saved = existing
          ? await predictionsApi.update(existing.id, predictedTeamId)
          : await predictionsApi.place(matchId, predictedTeamId);

        setPredictions((prev) => {
          const filtered = prev.filter((p) => p.matchId !== matchId);
          return [saved, ...filtered];
        });
        const lbMeta = await predictionsApi.leaderboardWithMeta();
        setLeaderboard(lbMeta.leaderboard);
        setRankingRule(lbMeta.rankingRule);
        addToast({
          title: existing ? 'Prediction updated' : 'Prediction locked in',
          description: `Picked ${saved.predictedTeamName}. Changes close at kickoff.`,
          variant: 'success',
        });
        return { ok: true };
      } catch (err) {
        const reason = reportApiError(err, 'Could not save prediction.');
        return { ok: false, reason };
      }
    },
    [predictions, addToast, reportApiError]
  );

  const resetDemoData = useCallback(() => {
    void refreshConnectionAndData();
  }, [refreshConnectionAndData]);

  // Preserve guest role visibility cleanly
  const currentRole: UserRole = isSignedIn ? currentUser.role : 'fan';
  void DEMO_USERS;

  const value = useMemo<AppContextValue>(
    () => ({
      dbConnected,
      dbMessage,
      isLoadingData,
      socketStatus,
      viewerCount,
      lastLiveUpdate,
      rankingRule,
      currentRole,
      currentUser,
      isSignedIn,
      tournaments,
      teams,
      matches,
      predictions,
      leaderboard,
      toasts,
      refreshConnectionAndData,
      switchDemoRole,
      loginWithApi,
      registerWithApi,
      bootstrapOrganiserWithApi,
      logout,
      updateProfile,
      createTournament,
      updateTournament,
      updateTournamentStatus,
      generateBracket,
      registerTeam,
      updateTeamStatus,
      withdrawTeamWithWalkover,
      updateMatchSchedule,
      updateMatchScore,
      completeMatch,
      recordWalkover,
      correctMatchResult,
      submitPrediction,
      addToast,
      dismissToast,
      resetDemoData,
    }),
    [
      dbConnected,
      dbMessage,
      isLoadingData,
      socketStatus,
      viewerCount,
      lastLiveUpdate,
      rankingRule,
      currentRole,
      currentUser,
      isSignedIn,
      tournaments,
      teams,
      matches,
      predictions,
      leaderboard,
      toasts,
      refreshConnectionAndData,
      switchDemoRole,
      loginWithApi,
      registerWithApi,
      bootstrapOrganiserWithApi,
      logout,
      updateProfile,
      createTournament,
      updateTournament,
      updateTournamentStatus,
      generateBracket,
      registerTeam,
      updateTeamStatus,
      withdrawTeamWithWalkover,
      updateMatchSchedule,
      updateMatchScore,
      completeMatch,
      recordWalkover,
      correctMatchResult,
      submitPrediction,
      addToast,
      dismissToast,
      resetDemoData,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
