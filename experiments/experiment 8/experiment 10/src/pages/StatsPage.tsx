import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Database, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { graphqlApi, type GraphQLStatsResult } from '../services/api';
import { StatCard } from '../components/StatCard';

const CHART_COLORS = ['#243B53', '#486581', '#3B8068', '#627D98', '#829AB1', '#94A3B8'];

export const StatsPage: React.FC = () => {
  const { tournaments, teams, matches, leaderboard, dbConnected, lastLiveUpdate } = useApp();
  const [sportFilter, setSportFilter] = useState<string>('All');
  const [gqlStats, setGqlStats] = useState<GraphQLStatsResult['stats'] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadGraphQLStats = async () => {
    if (!dbConnected) return;
    setLoading(true);
    setError(null);
    try {
      const res = await graphqlApi.stats(24);
      setGqlStats(res.stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load GraphQL statistics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadGraphQLStats();
  }, [dbConnected, lastLiveUpdate]);

  // Fallback derived view only when MongoDB is disconnected
  const fallbackMatchesBySport = useMemo(() => {
    const map = new Map<string, { sport: string; completed: number; active: number }>();
    matches.forEach((m) => {
      const curr = map.get(m.sport) ?? { sport: m.sport, completed: 0, active: 0 };
      if (m.status === 'completed' || m.status === 'walkover') curr.completed += 1;
      else curr.active += 1;
      map.set(m.sport, curr);
    });
    return Array.from(map.values());
  }, [matches]);

  const fallbackTeamsByCategory = useMemo(() => {
    let sports = 0;
    let esports = 0;
    teams.forEach((tm) => {
      if (tm.sport === 'Valorant' || tm.sport === 'BGMI') esports += 1;
      else sports += 1;
    });
    return [
      { name: 'Campus Sports', value: sports },
      { name: 'Esports', value: esports },
    ];
  }, [teams]);

  const matchesBySport = gqlStats ? gqlStats.matchesBySport : fallbackMatchesBySport;
  const teamsByCategory = gqlStats ? gqlStats.teamsByCategory : fallbackTeamsByCategory;

  const teamFormRows = useMemo(() => {
    const source = gqlStats
      ? gqlStats.teamForm
      : teams.map((tm) => {
          const played = tm.wins + tm.losses + tm.draws;
          return {
            id: tm.id,
            name: tm.name,
            shortName: tm.shortName,
            sport: tm.sport,
            department: tm.department,
            wins: tm.wins,
            losses: tm.losses,
            draws: tm.draws,
            winRate: played > 0 ? Math.round((tm.wins / played) * 100) : 0,
            recentForm: tm.recentForm,
          };
        });

    return source
      .filter((tm) => sportFilter === 'All' || tm.sport === sportFilter)
      .sort((a, b) => b.winRate - a.winRate || b.wins - a.wins)
      .slice(0, 12);
  }, [gqlStats, teams, sportFilter]);

  const totalMatches = gqlStats ? gqlStats.totalMatches : matches.length;
  const totalTeams = gqlStats ? gqlStats.totalTeams : teams.length;
  const totalPicks = gqlStats
    ? gqlStats.predictions.totalPicks
    : leaderboard.reduce((acc, r) => acc + r.predictionsMade, 0);
  const totalCorrect = gqlStats
    ? gqlStats.predictions.correctPicks
    : leaderboard.reduce((acc, r) => acc + r.correctPicks, 0);
  const avgAccuracy = gqlStats
    ? gqlStats.predictions.avgAccuracy
    : totalPicks > 0
      ? Math.round((totalCorrect / totalPicks) * 100)
      : 0;
  const activeTournaments = gqlStats
    ? gqlStats.totalTournaments - gqlStats.completedTournaments
    : tournaments.filter((t) => t.status !== 'completed').length;
  const completedTournaments = gqlStats
    ? gqlStats.completedTournaments
    : tournaments.filter((t) => t.status === 'completed').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#24313D]">Tournament Statistics</h1>
          <p className="text-sm text-[#667085] mt-1">
            Campus match volume, team form guides, and prediction accuracy powered by Apollo GraphQL
            and MongoDB aggregations.
          </p>
        </div>
        {dbConnected && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadGraphQLStats()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#486581] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#F7F9FC] disabled:opacity-50 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh Stats
          </button>
        )}
      </div>

      {/* Live GraphQL status banner */}
      <div
        className={`rounded-md px-4 py-3 text-xs flex items-center gap-2.5 border ${
          gqlStats && !error
            ? 'bg-[#EDF5F2] border-[#BDD7CD] text-[#295E4B]'
            : error
              ? 'bg-[#FCEEEE] border-[#EBC8C8] text-[#A63232]'
              : 'bg-[#FEF7E6] border-[#EBD59E] text-[#92600A]'
        }`}
      >
        <Database className="w-4 h-4 shrink-0" />
        <p>
          {gqlStats && !error ? (
            <>
              <strong className="font-semibold">Live Apollo GraphQL active</strong> · Aggregating
              directly from MongoDB (<code className="font-mono">/graphql</code>).
            </>
          ) : error ? (
            <>
              <strong className="font-semibold">GraphQL query error:</strong> {error}
            </>
          ) : (
            <>Showing preview statistics while waiting for a live MongoDB connection.</>
          )}
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Matches Tracked" value={totalMatches} accent="navy" />
        <StatCard label="Registered Teams" value={totalTeams} accent="slate" />
        <StatCard
          label="Avg Fan Accuracy"
          value={`${avgAccuracy}%`}
          helper={`${totalCorrect} of ${totalPicks} picks`}
          accent="green"
        />
        <StatCard
          label="Active Tournaments"
          value={activeTournaments}
          helper={`${completedTournaments} completed`}
        />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#24313D]">Matches by Sport</h2>
            <p className="text-xs text-[#667085]">Completed vs live and upcoming fixtures.</p>
          </div>
          <div className="h-[290px] w-full">
            {matchesBySport.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#7B8794]">
                No match statistics recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={matchesBySport} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="sport" tick={{ fill: '#667085', fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fill: '#667085', fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="completed" name="Completed" fill="#3B8068" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="active" name="Live / Upcoming" fill="#486581" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#24313D]">Participation Split</h2>
            <p className="text-xs text-[#667085]">Registered squads by category.</p>
          </div>
          <div className="h-[290px] w-full">
            {teamsByCategory.every((c) => c.value === 0) ? (
              <div className="h-full flex items-center justify-center text-xs text-[#7B8794]">
                No registered teams yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={teamsByCategory}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={58}
                    outerRadius={92}
                    paddingAngle={3}
                  >
                    {teamsByCategory.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Team Form & Win Rate Table */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EDF2F7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#24313D]">Team Form &amp; Win Rate</h2>
            <p className="text-xs text-[#667085]">Last five matches form indicator (W / L / D).</p>
          </div>
          <select
            aria-label="Filter team stats by sport"
            value={sportFilter}
            onChange={(e) => setSportFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D]"
          >
            <option value="All">All Sports</option>
            <option value="Cricket">Cricket</option>
            <option value="Valorant">Valorant</option>
            <option value="Football">Football</option>
            <option value="BGMI">BGMI</option>
            <option value="Badminton">Badminton</option>
            <option value="Table Tennis">Table Tennis</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F7F9FC] text-xs font-medium text-[#667085] border-b border-[#E2E8F0]">
              <tr>
                <th className="px-4 py-3">Team</th>
                <th className="px-4 py-3">Sport</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3 text-right">W–L–D</th>
                <th className="px-4 py-3 text-right">Win Rate</th>
                <th className="px-4 py-3">Recent Form</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2F7]">
              {teamFormRows.map((tm) => (
                <tr key={tm.id} className="hover:bg-[#F7F9FC]">
                  <td className="px-4 py-3 font-medium text-[#24313D]">{tm.name}</td>
                  <td className="px-4 py-3 text-[#667085]">{tm.sport}</td>
                  <td className="px-4 py-3 text-xs text-[#667085]">{tm.department}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#24313D]">
                    {tm.wins}–{tm.losses}–{tm.draws}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#243B53]">
                    {tm.winRate}%
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      {tm.recentForm.length > 0 ? (
                        tm.recentForm.map((r, i) => (
                          <span
                            key={i}
                            className={`w-5 h-5 rounded text-[10px] font-semibold flex items-center justify-center ${
                              r === 'W'
                                ? 'bg-[#EDF5F2] text-[#295E4B]'
                                : r === 'L'
                                  ? 'bg-[#FCEEEE] text-[#A63232]'
                                  : 'bg-[#FEF7E6] text-[#92600A]'
                            }`}
                          >
                            {r}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-[#7B8794]">—</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {teamFormRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#7B8794]">
                    No teams match this filter yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
