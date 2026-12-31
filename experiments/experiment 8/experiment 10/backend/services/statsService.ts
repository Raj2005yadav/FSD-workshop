import { MatchModel } from '../models/Match';
import { PredictionModel } from '../models/Prediction';
import { TeamModel } from '../models/Team';
import { TournamentModel } from '../models/Tournament';
import { queryLeaderboard } from './predictionService';

export interface StatsSummary {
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
    recentForm: string[];
  }>;
}

/**
 * Shared MongoDB aggregation service powering both REST (/api/stats)
 * and GraphQL (stats query) so statistics never drift out of sync.
 */
export async function getStatsSummary(limitTeams = 12): Promise<StatsSummary> {
  const safeLimit = Math.min(Math.max(1, limitTeams), 50);

  const [
    totalTournaments,
    liveTournaments,
    completedTournaments,
    totalTeams,
    totalMatches,
    matchesBySport,
    teamsByCategory,
    predictionAgg,
    topTeams,
  ] = await Promise.all([
    TournamentModel.countDocuments(),
    TournamentModel.countDocuments({ status: 'live' }),
    TournamentModel.countDocuments({ status: 'completed' }),
    TeamModel.countDocuments(),
    MatchModel.countDocuments(),
    MatchModel.aggregate<{ sport: string; completed: number; active: number }>([
      {
        $group: {
          _id: '$sport',
          completed: {
            $sum: {
              $cond: [{ $in: ['$status', ['completed', 'walkover']] }, 1, 0],
            },
          },
          active: {
            $sum: {
              $cond: [{ $in: ['$status', ['live', 'upcoming']] }, 1, 0],
            },
          },
        },
      },
      { $project: { _id: 0, sport: '$_id', completed: 1, active: 1 } },
      { $sort: { sport: 1 } },
    ]),
    TeamModel.aggregate<{ name: string; value: number }>([
      {
        $project: {
          category: {
            $cond: [{ $in: ['$sport', ['Valorant', 'BGMI']] }, 'Esports', 'Campus Sports'],
          },
        },
      },
      { $group: { _id: '$category', value: { $sum: 1 } } },
      { $project: { _id: 0, name: '$_id', value: 1 } },
      { $sort: { name: 1 } },
    ]),
    PredictionModel.aggregate<{
      totalPicks: number;
      settledPicks: number;
      correctPicks: number;
    }>([
      {
        $group: {
          _id: null,
          totalPicks: { $sum: 1 },
          settledPicks: {
            $sum: { $cond: [{ $ne: ['$outcome', 'pending'] }, 1, 0] },
          },
          correctPicks: {
            $sum: { $cond: [{ $eq: ['$outcome', 'won'] }, 1, 0] },
          },
        },
      },
    ]),
    TeamModel.find()
      .sort({ wins: -1, losses: 1, name: 1 })
      .limit(safeLimit)
      .select('name shortName sport department wins losses draws recentForm')
      .lean(),
  ]);

  const pred = predictionAgg[0] ?? { totalPicks: 0, settledPicks: 0, correctPicks: 0 };
  const avgAccuracy =
    pred.settledPicks > 0 ? Math.round((pred.correctPicks / pred.settledPicks) * 100) : 0;

  return {
    totalTournaments,
    liveTournaments,
    completedTournaments,
    totalTeams,
    totalMatches,
    predictions: {
      totalPicks: pred.totalPicks,
      correctPicks: pred.correctPicks,
      avgAccuracy,
    },
    matchesBySport,
    teamsByCategory,
    teamForm: topTeams.map((t) => {
      const wins = Number(t.wins || 0);
      const losses = Number(t.losses || 0);
      const draws = Number(t.draws || 0);
      const played = wins + losses + draws;
      return {
        id: String(t._id),
        name: t.name,
        shortName: t.shortName,
        sport: t.sport,
        department: t.department,
        wins,
        losses,
        draws,
        winRate: played > 0 ? Math.round((wins / played) * 100) : 0,
        recentForm: Array.isArray(t.recentForm) ? t.recentForm : [],
      };
    }),
  };
}

export interface HallOfFamePayload {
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
}

/**
 * Derives Hall of Fame champions & campus records directly from completed
 * MongoDB tournaments, matches, teams, and prediction leaderboard standings.
 * Zero duplicate or conflicting archive tables.
 */
export async function getHallOfFameData(sport?: string, limit = 20): Promise<HallOfFamePayload> {
  const safeLimit = Math.min(Math.max(1, limit), 50);
  const filter: Record<string, unknown> = {
    status: 'completed',
    championTeam: { $ne: null },
  };
  if (sport && sport !== 'All') {
    filter.sport = sport;
  }

  const completedTournaments = await TournamentModel.find(filter)
    .populate('championTeam', 'name captainName department')
    .sort({ endDate: -1 })
    .limit(safeLimit)
    .lean();

  const champions = await Promise.all(
    completedTournaments.map(async (t) => {
      const champ = t.championTeam as
        | { _id?: unknown; name?: string; captainName?: string; department?: string }
        | null;
      const finalMatch = await MatchModel.findOne({
        tournament: t._id,
        round: 'Final',
        status: { $in: ['completed', 'walkover'] },
      })
        .select('teamA teamB winner confirmedAt')
        .lean();

      let runnerUpTeam = 'Finalist';
      let finalScore = 'Final Completed';
      if (finalMatch) {
        const champId = champ?._id ? String(champ._id) : '';
        const isTeamAChamp = String(finalMatch.teamA?.team || '') === champId;
        runnerUpTeam = isTeamAChamp ? finalMatch.teamB.name : finalMatch.teamA.name;
        finalScore = `${finalMatch.teamA.score} – ${finalMatch.teamB.score}`;
      }

      const endDt = t.endDate ? new Date(t.endDate) : new Date();
      return {
        id: String(t._id),
        year: endDt.getUTCFullYear(),
        tournamentName: t.name,
        sport: t.sport,
        format: t.format,
        championTeam: champ?.name || 'Champion',
        runnerUpTeam,
        captain: champ?.captainName || '—',
        department: champ?.department || 'Campus',
        finalScore,
        completedAt: endDt.toISOString(),
      };
    })
  );

  // Derive live campus records from MongoDB
  const [mostWinsTeam, highestMatch, lb] = await Promise.all([
    TeamModel.findOne({ wins: { $gt: 0 } })
      .sort({ wins: -1, losses: 1 })
      .select('name department sport wins createdAt')
      .lean(),
    MatchModel.aggregate<{
      _id: unknown;
      sport: string;
      totalScore: number;
      teamAName: string;
      teamBName: string;
      teamAScore: number;
      teamBScore: number;
      year: number;
    }>([
      { $match: { status: 'completed' } },
      {
        $project: {
          sport: 1,
          totalScore: { $add: ['$teamA.score', '$teamB.score'] },
          teamAName: '$teamA.name',
          teamBName: '$teamB.name',
          teamAScore: '$teamA.score',
          teamBScore: '$teamB.score',
          year: { $year: { $ifNull: ['$confirmedAt', '$updatedAt'] } },
        },
      },
      { $sort: { totalScore: -1 } },
      { $limit: 1 },
    ]),
    queryLeaderboard(),
  ]);

  const records: HallOfFamePayload['records'] = [];
  if (mostWinsTeam) {
    records.push({
      id: `rec-wins-${String(mostWinsTeam._id)}`,
      title: 'Most Match Wins',
      holder: mostWinsTeam.name,
      department: mostWinsTeam.department,
      sport: mostWinsTeam.sport,
      value: `${mostWinsTeam.wins} wins`,
      year: new Date(mostWinsTeam.createdAt).getUTCFullYear(),
    });
  }
  if (highestMatch.length > 0 && highestMatch[0].totalScore > 0) {
    const hm = highestMatch[0];
    records.push({
      id: `rec-match-${String(hm._id)}`,
      title: 'Highest-Scoring Match',
      holder: `${hm.teamAName} vs ${hm.teamBName}`,
      department: `${hm.teamAScore} – ${hm.teamBScore}`,
      sport: hm.sport,
      value: `${hm.totalScore} pts`,
      year: hm.year || new Date().getUTCFullYear(),
    });
  }
  if (lb.length > 0 && lb[0].points > 0) {
    records.push({
      id: `rec-pred-${lb[0].userId}`,
      title: 'Top Prediction Score',
      holder: lb[0].name,
      department: `${lb[0].branch} · ${lb[0].section}`,
      sport: lb[0].favoriteSport,
      value: `${lb[0].points} pts`,
      year: new Date().getUTCFullYear(),
    });
  }

  return { champions, records };
}
