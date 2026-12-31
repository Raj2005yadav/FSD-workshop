import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Info, Lock, LogIn, Trophy } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';
import type { Match } from '../types';

function isMatchDeadlinePassed(match: Match, nowMs: number): boolean {
  if (!match.scheduledStartIso) return false;
  const startMs = new Date(match.scheduledStartIso).getTime();
  return !Number.isNaN(startMs) && nowMs >= startMs;
}

export const PredictionsPage: React.FC = () => {
  const {
    matches,
    tournaments,
    predictions,
    currentUser,
    isSignedIn,
    leaderboard,
    socketStatus,
    submitPrediction,
  } = useApp();

  const [tab, setTab] = useState<'open' | 'locked' | 'settled'>('open');
  const [busyMatchId, setBusyMatchId] = useState<string | null>(null);
  const [matchError, setMatchError] = useState<Record<string, string>>({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Tick every 30s so deadline-locked UI stays fresh without reload
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const tournamentMap = useMemo(
    () => new Map(tournaments.map((t) => [t.id, t.name])),
    [tournaments]
  );

  const myPreds = useMemo(
    () => (isSignedIn ? predictions.filter((p) => p.userId === currentUser.id) : []),
    [predictions, isSignedIn, currentUser.id]
  );
  const predByMatch = useMemo(
    () => new Map(myPreds.map((p) => [p.matchId, p])),
    [myPreds]
  );

  const openMatches = useMemo(
    () => matches.filter((m) => m.status === 'upcoming' && !isMatchDeadlinePassed(m, nowMs)),
    [matches, nowMs]
  );
  const lockedMatches = useMemo(
    () =>
      matches.filter(
        (m) =>
          m.status === 'live' ||
          (m.status === 'upcoming' && isMatchDeadlinePassed(m, nowMs))
      ),
    [matches, nowMs]
  );
  const settledMatches = useMemo(
    () => matches.filter((m) => m.status === 'completed' || m.status === 'walkover'),
    [matches]
  );

  const shownMatches =
    tab === 'open' ? openMatches : tab === 'locked' ? lockedMatches : settledMatches;

  const myEntry = isSignedIn ? leaderboard.find((r) => r.userId === currentUser.id) : undefined;
  const totalPoints = myEntry?.points ?? myPreds.reduce((sum, p) => sum + p.pointsAwarded, 0);
  const settledPreds = myPreds.filter((p) => p.outcome !== 'pending');
  const wonPreds = myPreds.filter((p) => p.outcome === 'won');

  const handlePick = async (matchId: string, teamId: string) => {
    setBusyMatchId(matchId);
    setMatchError((prev) => {
      const copy = { ...prev };
      delete copy[matchId];
      return copy;
    });
    const res = await submitPrediction(matchId, teamId);
    setBusyMatchId(null);
    if (!res.ok) {
      setMatchError((prev) => ({
        ...prev,
        [matchId]: res.reason || 'Prediction could not be saved.',
      }));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#24313D]">Fan Prediction League</h1>
          <p className="text-sm text-[#667085] mt-1">
            Pick match winners before kickoff to earn campus leaderboard points. Points-only fan
            engagement — no money, wagering, or monetary prizes.
          </p>
        </div>
        <Link
          to="/leaderboard"
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white text-[#243B53] border border-[#CBD5E1] rounded-md hover:bg-[#F7F9FC] whitespace-nowrap shrink-0"
        >
          <Trophy className="w-4 h-4" /> View Leaderboard
        </Link>
      </div>

      {/* Sign-in prompt */}
      {!isSignedIn && (
        <div className="bg-white border border-[#EBD59E] rounded-lg px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-[#24313D]">
            <LogIn className="w-4 h-4 text-[#92600A] shrink-0" />
            <span>
              Sign in to save predictions in MongoDB, earn points, and climb the campus leaderboard.
            </span>
          </div>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43]"
          >
            Sign In
          </Link>
        </div>
      )}

      {/* Summary metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="My Fan Points" value={`${totalPoints} pts`} accent="navy" />
        <StatCard
          label="Campus Rank"
          value={myEntry?.rank ? `${myEntry.isTied ? 'T-' : ''}#${myEntry.rank}` : '—'}
          helper={leaderboard.length > 0 ? `of ${leaderboard.length} fans` : 'No settled picks yet'}
          accent="slate"
        />
        <StatCard
          label="Correct Picks"
          value={`${wonPreds.length} / ${settledPreds.length}`}
          helper="Settled matches"
          accent="green"
        />
        <StatCard
          label="Open to Predict"
          value={openMatches.filter((m) => m.teamA.teamId && m.teamB.teamId).length}
          helper={socketStatus === 'connected' ? 'Live lock active' : 'Server deadline active'}
        />
      </div>

      {/* Fair play & privacy rule */}
      <div className="bg-[#F0F4F8] border border-[#CBD5E1] rounded-md px-4 py-3 text-xs text-[#24313D] flex items-center gap-2.5">
        <Info className="w-4 h-4 shrink-0 text-[#486581]" />
        <p>
          <strong>Fair play &amp; privacy:</strong> Deadlines are strictly enforced on the server —
          picks lock automatically at scheduled kickoff or match start, and you may change your pick
          only before kickoff. Other fans&apos; picks stay hidden before the match begins.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-md w-fit max-w-full overflow-x-auto">
        {(
          [
            { id: 'open', label: `Open Picks (${openMatches.length})` },
            { id: 'locked', label: `Locked / Live (${lockedMatches.length})` },
            { id: 'settled', label: `Settled (${settledMatches.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap tabular-nums ${
              tab === t.id
                ? 'bg-white text-[#243B53] shadow-xs'
                : 'text-[#667085] hover:text-[#24313D]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Prediction Cards */}
      {shownMatches.length === 0 ? (
        <EmptyState
          title="No matches in this tab"
          description="Check another tab to browse open predictions or settled results."
          actionLabel="View Open Picks"
          onAction={() => setTab('open')}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {shownMatches.map((match) => {
            const pred = predByMatch.get(match.id);
            const deadlinePassed = isMatchDeadlinePassed(match, nowMs);
            const isOpen = match.status === 'upcoming' && !deadlinePassed;
            const teamsReady = Boolean(match.teamA.teamId && match.teamB.teamId);
            const isBusy = busyMatchId === match.id;
            const errorMsg = matchError[match.id];

            return (
              <div
                key={match.id}
                className="bg-white border border-[#E2E8F0] rounded-lg p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#667085]">
                      <span className="font-mono font-medium text-[#243B53]">{match.code}</span> ·{' '}
                      {match.sport} · {match.round}
                    </p>
                    <p className="text-xs text-[#7B8794] mt-0.5">
                      {tournamentMap.get(match.tournamentId)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-xs font-medium text-[#486581] tabular-nums">
                      +{match.predictionPoints} pts
                    </span>
                    <StatusBadge
                      status={
                        isOpen ? 'open' : pred && pred.outcome !== 'pending' ? pred.outcome : 'locked'
                      }
                    />
                  </div>
                </div>

                {errorMsg && (
                  <div className="px-3 py-2 rounded border border-[#EBC8C8] bg-[#FCEEEE] text-xs text-[#A63232]">
                    {errorMsg}
                  </div>
                )}

                {/* Winner selection buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[match.teamA, match.teamB].map((side, idx) => {
                    const isPicked = pred?.predictedTeamId === side.teamId && Boolean(side.teamId);
                    const isWinner = match.winnerTeamId && match.winnerTeamId === side.teamId;
                    const disabled = !isSignedIn || !isOpen || !teamsReady || isBusy;
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={disabled}
                        onClick={() => side.teamId && void handlePick(match.id, side.teamId)}
                        className={`p-3.5 rounded-lg border text-left transition-colors flex items-center justify-between gap-2 ${
                          isPicked
                            ? 'bg-[#243B53] text-white border-[#243B53]'
                            : isWinner
                              ? 'bg-[#EDF5F2] border-[#BDD7CD] text-[#295E4B]'
                              : disabled
                                ? 'bg-[#F7F9FC] border-[#E2E8F0] text-[#7B8794] cursor-not-allowed'
                                : 'bg-[#F7F9FC] border-[#CBD5E1] text-[#24313D] hover:border-[#243B53] hover:bg-[#EDF2F7]'
                        }`}
                      >
                        <div className="min-w-0">
                          <span
                            className={`block text-[11px] font-mono ${
                              isPicked ? 'text-[#CBD5E1]' : 'text-[#7B8794]'
                            }`}
                          >
                            {side.shortName}
                          </span>
                          <span className="block text-sm font-medium truncate">{side.name}</span>
                        </div>
                        {isPicked ? (
                          <Check className="w-4 h-4 text-white shrink-0" />
                        ) : !isOpen ? (
                          <Lock className="w-3.5 h-3.5 opacity-60 shrink-0" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-[#EDF2F7] flex flex-wrap items-center justify-between gap-2 text-xs text-[#667085]">
                  <span className="tabular-nums">
                    {match.scheduledDate} · {match.scheduledTime}
                    {match.status === 'upcoming' && deadlinePassed ? ' (Deadline passed)' : ''}
                  </span>
                  <span className="font-medium">
                    {!teamsReady
                      ? 'Waiting for teams to advance'
                      : pred
                        ? pred.outcome === 'won'
                          ? `Earned +${pred.pointsAwarded} pts`
                          : pred.outcome === 'lost'
                            ? 'Earned 0 pts'
                            : isOpen
                              ? `Your pick: ${pred.predictedTeamName} (tap other team to change)`
                              : `Locked pick: ${pred.predictedTeamName}`
                        : !isSignedIn
                          ? 'Sign in to predict'
                          : isOpen
                            ? 'Select a team to predict'
                            : 'No pick placed before deadline'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
