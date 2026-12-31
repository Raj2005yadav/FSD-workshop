import React, { useMemo, useState } from 'react';
import { Award, Info, Radio, Search, Trophy, WifiOff } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Sport } from '../types';

const SPORT_FILTERS: Array<'All' | Sport> = [
  'All',
  'Cricket',
  'Valorant',
  'Football',
  'Badminton',
  'Table Tennis',
];

export const LeaderboardPage: React.FC = () => {
  const { leaderboard, currentUser, isSignedIn, rankingRule, socketStatus } = useApp();
  const [search, setSearch] = useState('');
  const [sportFilter, setSportFilter] = useState<'All' | Sport>('All');

  // Preserve server-computed competition rank & tie status from MongoDB aggregation
  const filteredRows = useMemo(() => {
    return leaderboard
      .map((entry, idx) => ({
        ...entry,
        displayRank: entry.rank ?? idx + 1,
        settled: entry.settledPicks ?? entry.predictionsMade,
        pct:
          entry.accuracy ??
          (entry.predictionsMade > 0
            ? Math.round((entry.correctPicks / entry.predictionsMade) * 100)
            : 0),
      }))
      .filter((entry) => {
        const matchSport = sportFilter === 'All' || entry.favoriteSport === sportFilter;
        const q = search.trim().toLowerCase();
        const matchSearch =
          !q ||
          entry.name.toLowerCase().includes(q) ||
          entry.branch.toLowerCase().includes(q) ||
          entry.section.toLowerCase().includes(q) ||
          entry.rollNo.toLowerCase().includes(q);
        return matchSport && matchSearch;
      });
  }, [leaderboard, search, sportFilter]);

  const topThree = leaderboard.slice(0, 3);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#24313D]">Fan Prediction Leaderboard</h1>
          <p className="text-sm text-[#667085] mt-1">
            Live campus standings computed via MongoDB aggregation after confirmed match results.
            Points-only engagement — no cash prizes or wagering.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium shrink-0 ${
            socketStatus === 'connected'
              ? 'bg-[#EDF5F2] border-[#BDD7CD] text-[#295E4B]'
              : 'bg-[#FEF7E6] border-[#EBD59E] text-[#92600A]'
          }`}
        >
          {socketStatus === 'connected' ? (
            <Radio className="w-3.5 h-3.5" />
          ) : (
            <WifiOff className="w-3.5 h-3.5" />
          )}
          {socketStatus === 'connected' ? 'Live Updates On' : 'Reconnecting…'}
        </span>
      </div>

      {/* Ranking & Tie-breaking Rule */}
      <div className="bg-[#F0F4F8] border border-[#CBD5E1] rounded-md px-4 py-3 text-xs text-[#24313D] flex items-start gap-2.5">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#486581]" />
        <p>
          <strong>Ranking rule:</strong> {rankingRule}
        </p>
      </div>

      {/* Top 3 podium cards */}
      {topThree.length > 0 && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {topThree.map((entry, idx) => {
            const rankNum = entry.rank ?? idx + 1;
            const isFirst = rankNum === 1;
            const settled = entry.settledPicks ?? entry.predictionsMade;
            return (
              <div
                key={entry.userId}
                className={`rounded-lg p-5 bg-white border flex flex-col justify-between gap-4 ${
                  isFirst ? 'border-[#243B53]/40 border-t-2 border-t-[#243B53]' : 'border-[#E2E8F0]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-semibold tracking-wide inline-flex items-center gap-1.5 ${
                      isFirst ? 'text-[#243B53]' : 'text-[#486581]'
                    }`}
                  >
                    {isFirst ? <Trophy className="w-4 h-4" /> : <Award className="w-4 h-4" />}
                    Rank {entry.isTied ? `T-#${rankNum}` : `#${rankNum}`}
                  </span>
                  <span className="text-xs font-mono text-[#7B8794]">{entry.section}</span>
                </div>

                <div>
                  <h2 className="text-lg font-semibold text-[#24313D]">{entry.name}</h2>
                  <p className="text-xs text-[#667085] mt-0.5">{entry.branch}</p>
                </div>

                <div className="pt-3 border-t border-[#EDF2F7] flex items-baseline justify-between">
                  <span className="text-xl font-mono font-semibold tabular-nums text-[#243B53]">
                    {entry.points} pts
                  </span>
                  <span className="text-xs tabular-nums text-[#667085]">
                    {entry.correctPicks}/{settled} settled
                  </span>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Filter toolbar */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex flex-col md:flex-row gap-3 md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#7B8794] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student, roll no., branch, or section..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D] focus:outline-none focus:ring-2 focus:ring-[#243B53]/20 focus:border-[#243B53]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SPORT_FILTERS.map((sp) => (
            <button
              key={sp}
              type="button"
              onClick={() => setSportFilter(sp)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                sportFilter === sp
                  ? 'bg-[#243B53] text-white border-[#243B53]'
                  : 'bg-[#F7F9FC] text-[#486581] border-[#E2E8F0] hover:border-[#486581]'
              }`}
            >
              {sp}
            </button>
          ))}
        </div>
      </div>

      {/* Full standings table */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F7F9FC] text-xs font-medium text-[#667085] border-b border-[#E2E8F0]">
              <tr>
                <th className="px-4 py-3">Rank</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Branch / Section</th>
                <th className="px-4 py-3">Favourite Sport</th>
                <th className="px-4 py-3 text-right">Accuracy</th>
                <th className="px-4 py-3 text-right">Streak</th>
                <th className="px-4 py-3 text-right">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2F7]">
              {filteredRows.map((row) => {
                const isMe = isSignedIn && row.userId === currentUser.id;
                return (
                  <tr
                    key={row.userId}
                    className={
                      isMe ? 'bg-[#EDF2F7] font-medium' : 'hover:bg-[#F7F9FC] transition-colors'
                    }
                  >
                    <td className="px-4 py-3 font-mono font-semibold tabular-nums text-[#243B53]">
                      {row.isTied ? `T-#${row.displayRank}` : `#${row.displayRank}`}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-[#24313D]">{row.name}</span>
                      {isMe && (
                        <span className="ml-2 text-[11px] font-medium text-[#486581]">(You)</span>
                      )}
                      <span className="block text-[11px] font-mono text-[#7B8794]">
                        {row.rollNo}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#667085]">
                      {row.branch} · {row.section}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#24313D]">{row.favoriteSport}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#24313D]">
                      {row.pct}% ({row.correctPicks}/{row.settled})
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#486581]">
                      {row.streak}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#243B53]">
                      {row.points}
                    </td>
                  </tr>
                );
              })}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#7B8794]">
                    {leaderboard.length === 0
                      ? 'No predictions have been placed yet. Make a pick on upcoming matches to appear on the leaderboard.'
                      : 'No leaderboard entries match your filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
