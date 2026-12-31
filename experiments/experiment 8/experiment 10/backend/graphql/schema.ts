export const typeDefs = `#graphql
  type HealthStatus {
    status: String!
    database: String!
    configured: Boolean!
    service: String!
    timestamp: String!
  }

  type ByeAssignment {
    teamId: ID!
    name: String!
    shortName: String!
    seed: Int!
    round: String!
    targetMatchCode: String!
  }

  type StandingRow {
    teamId: ID!
    name: String!
    shortName: String!
    department: String!
    status: String!
    played: Int!
    wins: Int!
    draws: Int!
    losses: Int!
    pointsFor: Int!
    pointsAgainst: Int!
    diff: Int!
    points: Int!
  }

  type MatchSide {
    teamId: ID
    name: String!
    shortName: String!
    score: Float!
    subScore: String
  }

  type Match {
    id: ID!
    code: String!
    tournamentId: ID!
    sport: String!
    round: String!
    roundNumber: Int!
    bracketSlot: Int!
    nextMatchId: ID
    nextMatchSide: String
    teamA: MatchSide!
    teamB: MatchSide!
    status: String!
    winnerTeamId: ID
    scheduledStart: String!
    durationMinutes: Int!
    venue: String!
    periodLabel: String
    scoreSummary: String
    predictionPoints: Int!
    resultVersion: Int!
    correctionReason: String
    updatedAt: String!
  }

  type Team {
    id: ID!
    name: String!
    shortName: String!
    tournamentId: ID!
    sport: String!
    department: String!
    captainName: String!
    status: String!
    seed: Int
    playerCount: Int!
    wins: Int!
    losses: Int!
    draws: Int!
    played: Int!
    winRate: Int!
    recentForm: [String!]!
    matches(limit: Int = 20): [Match!]!
  }

  type Tournament {
    id: ID!
    code: String!
    name: String!
    sport: String!
    category: String!
    format: String!
    status: String!
    startDate: String!
    endDate: String!
    venue: String!
    maxTeams: Int!
    description: String!
    prizeNote: String!
    rules: [String!]!
    bracketGenerated: Boolean!
    bracketSize: Int!
    totalRounds: Int!
    championTeamId: ID
    byes: [ByeAssignment!]!
    registeredTeamsCount: Int!
    approvedTeamsCount: Int!
    teams(status: String, limit: Int = 64): [Team!]!
    matches(status: String, limit: Int = 100): [Match!]!
    standings: [StandingRow!]!
  }

  type LeaderboardEntry {
    userId: ID!
    name: String!
    rollNo: String!
    branch: String!
    section: String!
    favoriteSport: String!
    points: Int!
    predictionsMade: Int!
    settledPicks: Int!
    pendingPicks: Int!
    correctPicks: Int!
    accuracy: Int!
    streak: Int!
    rank: Int!
    isTied: Boolean!
  }

  type LeaderboardPayload {
    rankingRule: String!
    count: Int!
    entries: [LeaderboardEntry!]!
  }

  type SportMatchCount {
    sport: String!
    completed: Int!
    active: Int!
  }

  type CategoryCount {
    name: String!
    value: Int!
  }

  type PredictionSummaryStats {
    totalPicks: Int!
    correctPicks: Int!
    avgAccuracy: Int!
  }

  type TeamFormStat {
    id: ID!
    name: String!
    shortName: String!
    sport: String!
    department: String!
    wins: Int!
    losses: Int!
    draws: Int!
    winRate: Int!
    recentForm: [String!]!
  }

  type TournamentStats {
    totalTournaments: Int!
    liveTournaments: Int!
    completedTournaments: Int!
    totalTeams: Int!
    totalMatches: Int!
    predictions: PredictionSummaryStats!
    matchesBySport: [SportMatchCount!]!
    teamsByCategory: [CategoryCount!]!
    teamForm: [TeamFormStat!]!
  }

  type HallOfFameChampion {
    id: ID!
    year: Int!
    tournamentName: String!
    sport: String!
    format: String!
    championTeam: String!
    runnerUpTeam: String!
    captain: String!
    department: String!
    finalScore: String!
    completedAt: String!
  }

  type HistoricRecord {
    id: ID!
    title: String!
    holder: String!
    department: String!
    sport: String!
    value: String!
    year: Int!
  }

  type HallOfFamePayload {
    champions: [HallOfFameChampion!]!
    records: [HistoricRecord!]!
  }

  type UserPrediction {
    id: ID!
    matchId: ID!
    tournamentId: ID!
    selectedWinnerId: ID!
    selectedWinnerName: String!
    outcome: String!
    points: Int!
    createdAt: String!
    settledAt: String
  }

  type AdminSummary {
    pendingTeams: Int!
    totalUsers: Int!
    organisers: Int!
    scorers: Int!
    fans: Int!
    completedMatches: Int!
    liveMatches: Int!
  }

  type Query {
    health: HealthStatus!

    tournaments(status: String, sport: String, limit: Int = 20): [Tournament!]!
    tournament(id: ID!): Tournament
    tournamentStandings(tournamentId: ID!): [StandingRow!]!

    teams(tournamentId: ID, sport: String, status: String, limit: Int = 50): [Team!]!
    team(id: ID!): Team

    matches(
      tournamentId: ID
      sport: String
      status: String
      teamId: ID
      limit: Int = 50
    ): [Match!]!

    leaderboard(limit: Int = 50): LeaderboardPayload!
    stats(topTeamsLimit: Int = 12): TournamentStats!
    hallOfFame(sport: String, limit: Int = 20): HallOfFamePayload!

    # Authenticated user's own predictions only
    myPredictions(limit: Int = 50): [UserPrediction!]!

    # Organiser-only administrative metrics
    adminSummary: AdminSummary!
  }
`;
