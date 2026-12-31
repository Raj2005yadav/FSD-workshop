import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Radio, Target, Trophy, WifiOff } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';

export const FanDashboardPage: React.FC = () => {
  const { currentUser, isSignedIn, predictions, matches, leaderboard, socketStatus } = useApp();
  const navigate = useNavigate();

  const myPredictions = useMemo(
    () => (isSignedIn ? predictions.filter((p) => p.userId === currentUser.id) : []),
    [predictions, isSignedIn, currentUser.id]
  );

  const myEntry = isSignedIn ? leaderboard.find((r) => r.userId === currentUser.id) : null;
  const settled = myPredictions.filter((p) => p.outcome !== 'pending');
  const won = myPredictions.filter((p) => p.outcome === 'won');
  const accuracy =
    myEntry?.accuracy ?? (settled.length > 0 ? Math.round((won.length / settled.length) * 100) : 0);

  const matchMap = useMemo(() => new Map(matches.map((m) => [m.id, m])), [matches]);
  const openMatchesCount = matches.filter((m) => {
    if (m.status !== 'upcoming' || !m.teamA.teamId || !m.teamB.teamId) return false;
    if (!m.scheduledStartIso) return true;
    return Date.now() < new Date(m.scheduledStartIso).getTime();
  }).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <p className="text-xs font-medium text-[#486581] mb-1 inline-flex items-center gap-1.5">
            {socketStatus === 'connected' ? (
              <Radio className="w-3.5 h-3.5 text-[#3B8068]" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-[#A63232]" />
            )}
            Fan Workspace ·{' '}
            {socketStatus === 'connected' ? 'Live Sync Active' : 'Offline Fallback'}
          </p>
          <h1 className="text-2xl font-semibold text-[#24313D]">
            Welcome back, {currentUser.name.split(' ')[0]}
          </h1>
          <p className="text-sm text-[#667085] mt-1">
            Track your prediction points, campus rank, and locked picks (points-only — no real money
            involved).
          </p>
        </div>

        <Link
          to="/predictions"
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43] whitespace-nowrap shrink-0"
        >
          <Target className="w-4 h-4" /> Make Predictions ({openMatchesCount} open)
        </Link>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Fan Points"
          value={`${myEntry?.points ?? myPredictions.reduce((s, p) => s + p.pointsAwarded, 0)} pts`}
          helper="Confirmed results only"
          accent="navy"
        />
        <StatCard
          label="Leaderboard Rank"
          value={
            myEntry?.rank ? `${myEntry.isTied ? 'T-' : ''}#${myEntry.rank}` : 'Unranked'
          }
          helper={`Out of ${leaderboard.length} fans`}
          accent="slate"
        />
        <StatCard
          label="Predictions Made"
          value={myPredictions.length}
          helper={`${myPredictions.filter((p) => p.outcome === 'pending').length} pending results`}
        />
        <StatCard
          label="Pick Accuracy"
          value={`${accuracy}%`}
          helper={`${won.length} won · Streak ${myEntry?.streak ?? 0}`}
          accent="green"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Recent Predictions */}
        <section className="xl:col-span-2 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EDF2F7] flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#24313D]">My Predictions</h2>
            <Link
              to="/predictions"
              className="text-xs font-medium text-[#243B53] hover:underline"
            >
              Open league
            </Link>
          </div>
          {myPredictions.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No predictions yet"
                description="Pick winners in upcoming matches to start climbing the leaderboard."
                actionLabel="Predict Now"
                onAction={() => navigate('/predictions')}
              />
            </div>
          ) : (
            <div className="divide-y divide-[#EDF2F7]">
              {myPredictions.map((pred) => {
                const match = matchMap.get(pred.matchId);
                return (
                  <div
                    key={pred.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-[#243B53]">
                        {match?.code ?? 'Match'} · {match?.sport ?? 'Fixture'}
                      </p>
                      <p className="text-sm font-medium text-[#24313D]">
                        {match ? `${match.teamA.name} vs ${match.teamB.name}` : 'Campus Fixture'}
                      </p>
                      <p className="text-xs text-[#667085]">
                        Picked: <strong>{pred.predictedTeamName}</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#24313D]">
                        {pred.outcome === 'won'
                          ? `+${pred.pointsAwarded} pts`
                          : pred.outcome === 'lost'
                            ? '0 pts'
                            : 'Pending'}
                      </span>
                      <StatusBadge status={pred.outcome} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Mini Leaderboard */}
        <aside className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EDF2F7] flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#24313D] inline-flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#486581]" /> Top Fans
            </h2>
            <Link
              to="/leaderboard"
              className="text-xs font-medium text-[#243B53] hover:underline inline-flex items-center gap-1"
            >
              Full <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          {leaderboard.length === 0 ? (
            <p className="px-5 py-8 text-center text-xs text-[#7B8794]">
              Rankings appear here once fans place predictions.
            </p>
          ) : (
            <ol className="divide-y divide-[#EDF2F7]">
              {leaderboard.slice(0, 5).map((row, idx) => (
                <li
                  key={row.userId}
                  className={`px-5 py-3 flex items-center justify-between gap-3 ${
                    isSignedIn && row.userId === currentUser.id ? 'bg-[#EDF2F7]' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-6 rounded-full bg-[#F1F5F9] text-[#243B53] text-[11px] font-semibold flex items-center justify-center tabular-nums shrink-0">
                      {row.isTied ? `T${row.rank ?? idx + 1}` : row.rank ?? idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#24313D] truncate">{row.name}</p>
                      <p className="text-[11px] text-[#7B8794] truncate">{row.section}</p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#243B53] tabular-nums shrink-0">
                    {row.points}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </aside>
      </div>
    </div>
  );
};
