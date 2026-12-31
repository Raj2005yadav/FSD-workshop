export type UserRole = 'organiser' | 'scorer' | 'fan';

export type Sport =
  | 'Cricket'
  | 'Football'
  | 'Valorant'
  | 'BGMI'
  | 'Badminton'
  | 'Table Tennis';

export type TournamentStatus = 'live' | 'upcoming' | 'completed';

export type TournamentFormat = 'Knockout' | 'Round-Robin';

export type MatchStatus = 'upcoming' | 'live' | 'completed' | 'walkover';

export type TeamStatus = 'approved' | 'pending' | 'rejected' | 'withdrawn';

export type BracketRound =
  | 'Round of 32'
  | 'Round of 16'
  | 'Quarterfinal'
  | 'Semifinal'
  | 'Final'
  | 'Group Stage'
  | string;

export type PredictionOutcome = 'pending' | 'won' | 'lost';

export type SocketStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface ByeAssignment {
  teamId: string;
  name: string;
  shortName: string;
  seed: number;
  round: string;
  targetMatchCode: string;
}

export interface RoundRobinStanding {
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

export interface ScheduleConflict {
  type: 'team_overlap' | 'venue_overlap';
  severity: 'error' | 'warning';
  message: string;
  teamId?: string;
  teamName?: string;
  venue?: string;
  conflictingMatchCode: string;
  conflictingMatchId?: string;
  conflictingStart: string;
  conflictingEnd: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  rollNo: string;
  branch: string;
  section: string;
  semester: string;
  role: UserRole;
  avatarInitials: string;
  favoriteSport: Sport;
  joinedAt: string;
}

export interface Player {
  id: string;
  name: string;
  rollNo: string;
  position: string;
}

export interface Team {
  id: string;
  name: string;
  shortName: string;
  tournamentId: string;
  sport: Sport;
  department: string;
  captainName: string;
  captainRollNo: string;
  status: TeamStatus;
  seed?: number;
  players: Player[];
  wins: number;
  losses: number;
  draws: number;
  recentForm: Array<'W' | 'L' | 'D'>;
  registeredAt: string;
}

export interface Tournament {
  id: string;
  code: string;
  name: string;
  sport: Sport;
  category: 'Sports' | 'Esports';
  format: TournamentFormat;
  status: TournamentStatus;
  registrationStartDate?: string;
  registrationEndDate?: string;
  startDate: string;
  endDate: string;
  matchDurationMinutes?: number;
  breakMinutes?: number;
  venue: string;
  maxTeams: number;
  registeredTeamsCount: number;
  approvedTeamsCount?: number;
  organiserId?: string;
  organiserName: string;
  description: string;
  prizeNote: string;
  rules: string[];
  featured: boolean;
  championTeamId?: string;
  bracketGenerated?: boolean;
  bracketSize?: number;
  totalRounds?: number;
  byes?: ByeAssignment[];
}

export interface MatchParticipant {
  teamId: string | null;
  name: string;
  shortName: string;
  score: number;
  subScore?: string;
}

export interface Match {
  id: string;
  code: string;
  tournamentId: string;
  sport: Sport;
  round: BracketRound;
  roundNumber?: number;
  bracketSlot: number;
  nextMatchId?: string | null;
  nextMatchSide?: 'teamA' | 'teamB';
  teamA: MatchParticipant;
  teamB: MatchParticipant;
  status: MatchStatus;
  winnerTeamId: string | null;
  scheduledStartIso?: string;
  scheduledDate: string;
  scheduledTime: string;
  durationMinutes?: number;
  venue: string;
  periodLabel?: string;
  scoreSummary?: string;
  scorerName?: string;
  predictionPoints: number;
  resultVersion?: number;
  correctionReason?: string;
  updatedAt: string;
}

export interface Prediction {
  id: string;
  userId: string;
  matchId: string;
  tournamentId: string;
  predictedTeamId: string;
  predictedTeamName: string;
  submittedAt: string;
  outcome: PredictionOutcome;
  pointsAwarded: number;
}

export interface LeaderboardEntry {
  userId: string;
  name: string;
  rollNo: string;
  branch: string;
  section: string;
  predictionsMade: number;
  settledPicks?: number;
  pendingPicks?: number;
  correctPicks: number;
  accuracy?: number;
  streak: number;
  points: number;
  rank?: number;
  isTied?: boolean;
  favoriteSport: Sport;
}

export interface HallOfFameChampion {
  id: string;
  season: string;
  year: number;
  tournamentName: string;
  sport: Sport;
  championTeam: string;
  runnerUpTeam: string;
  captain: string;
  department: string;
  finalScore: string;
  mvpName: string;
  mvpStat: string;
}

export interface HistoricRecord {
  id: string;
  title: string;
  holder: string;
  department: string;
  sport: Sport;
  value: string;
  year: number;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'info' | 'warning' | 'error';
}
