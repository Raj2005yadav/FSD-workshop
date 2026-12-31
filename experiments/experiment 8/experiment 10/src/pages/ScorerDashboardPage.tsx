import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Edit3, Minus, Play, Plus, RefreshCw, Save, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';
import type { Match } from '../types';

export const ScorerDashboardPage: React.FC = () => {
  const {
    currentRole,
    matches,
    tournaments,
    updateMatchScore,
    completeMatch,
    recordWalkover,
    correctMatchResult,
    refreshConnectionAndData,
  } = useApp();

  const actionableMatches = useMemo(
    () => matches.filter((m) => m.status === 'live' || m.status === 'upcoming'),
    [matches]
  );
  const completedMatches = useMemo(
    () => matches.filter((m) => m.status === 'completed' || m.status === 'walkover'),
    [matches]
  );

  const tournamentMap = useMemo(
    () => new Map(tournaments.map((t) => [t.id, t.name])),
    [tournaments]
  );

  const [selectedId, setSelectedId] = useState<string>(actionableMatches[0]?.id ?? '');
  const selectedMatch =
    actionableMatches.find((m) => m.id === selectedId) ?? actionableMatches[0] ?? null;

  const [scoreA, setScoreA] = useState(0);
  const [scoreB, setScoreB] = useState(0);
  const [subA, setSubA] = useState('');
  const [subB, setSubB] = useState('');
  const [period, setPeriod] = useState('');
  const [summary, setSummary] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [busy, setBusy] = useState(false);

  // Organiser-only result correction modal state
  const [correctingMatch, setCorrectingMatch] = useState<Match | null>(null);
  const [corrWinnerId, setCorrWinnerId] = useState('');
  const [corrScoreA, setCorrScoreA] = useState(0);
  const [corrScoreB, setCorrScoreB] = useState(0);
  const [corrReason, setCorrReason] = useState('');
  const [corrSummary, setCorrSummary] = useState('');
  const [corrError, setCorrError] = useState('');

  const openCorrection = (m: Match) => {
    setCorrectingMatch(m);
    setCorrWinnerId(m.winnerTeamId || m.teamA.teamId || '');
    setCorrScoreA(m.teamA.score);
    setCorrScoreB(m.teamB.score);
    setCorrReason('');
    setCorrSummary('');
    setCorrError('');
  };

  const handleConfirmCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctingMatch) return;
    if (!corrWinnerId) {
      setCorrError('Please select the corrected official winner.');
      return;
    }
    if (corrReason.trim().length < 3) {
      setCorrError('Please provide a clear reason (at least 3 characters).');
      return;
    }
    setBusy(true);
    setCorrError('');
    const res = await correctMatchResult(correctingMatch.id, {
      winnerTeamId: corrWinnerId,
      scoreA: corrScoreA,
      scoreB: corrScoreB,
      reason: corrReason.trim(),
      summary: corrSummary.trim() || undefined,
    });
    setBusy(false);
    if (!res.ok) {
      setCorrError(res.reason || 'Unable to correct result.');
    } else {
      setCorrectingMatch(null);
    }
  };

  useEffect(() => {
    if (selectedMatch) {
      setScoreA(selectedMatch.teamA.score);
      setScoreB(selectedMatch.teamB.score);
      setSubA(selectedMatch.teamA.subScore ?? '');
      setSubB(selectedMatch.teamB.subScore ?? '');
      setPeriod(selectedMatch.periodLabel ?? '');
      setSummary(selectedMatch.scoreSummary ?? '');
      setFeedback(null);
    }
  }, [selectedMatch?.id]);

  const validateScores = (): string | null => {
    if (!Number.isFinite(scoreA) || scoreA < 0 || !Number.isFinite(scoreB) || scoreB < 0) {
      return 'Scores must be valid non-negative numbers.';
    }
    return null;
  };

  const handleSave = async (statusOverride?: 'live' | 'upcoming') => {
    if (!selectedMatch) return;
    const err = validateScores();
    if (err) {
      setFeedback({ type: 'error', text: err });
      return;
    }
    setBusy(true);
    setFeedback(null);
    const res = await updateMatchScore(selectedMatch.id, {
      scoreA,
      scoreB,
      subScoreA: subA,
      subScoreB: subB,
      periodLabel: period,
      scoreSummary: summary,
      status: statusOverride ?? selectedMatch.status,
    });
    setBusy(false);
    setFeedback(
      res.ok
        ? { type: 'success', text: 'Match score saved to database.' }
        : { type: 'error', text: res.reason || 'Unable to save score.' }
    );
  };

  const handleFinalize = async (winnerTeamId: string, winnerName: string) => {
    if (!selectedMatch) return;
    const err = validateScores();
    if (err) {
      setFeedback({ type: 'error', text: err });
      return;
    }
    if (scoreA === scoreB && !summary.trim()) {
      setFeedback({
        type: 'error',
        text: 'Scores are tied. Add a tiebreak note (e.g., Super Over / Penalties) before confirming a winner.',
      });
      return;
    }

    setBusy(true);
    setFeedback(null);
    const res = await completeMatch(
      selectedMatch.id,
      winnerTeamId,
      summary.trim() || `${winnerName} defeated opponent (${scoreA}–${scoreB})`,
      { scoreA, scoreB }
    );
    setBusy(false);
    setFeedback(
      res.ok
        ? { type: 'success', text: `${selectedMatch.code} finalized. ${winnerName} advanced.` }
        : { type: 'error', text: res.reason || 'Unable to finalize match.' }
    );
  };

  const handleWalkover = async (advancingTeamId: string, teamName: string) => {
    if (!selectedMatch) return;
    setBusy(true);
    setFeedback(null);
    const res = await recordWalkover(
      selectedMatch.id,
      advancingTeamId,
      summary.trim() || `Walkover awarded to ${teamName}`
    );
    setBusy(false);
    setFeedback(
      res.ok
        ? { type: 'success', text: `Walkover logged. ${teamName} advanced.` }
        : { type: 'error', text: res.reason || 'Unable to record walkover.' }
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <p className="text-xs font-medium text-[#486581] mb-1">Scorer Workspace</p>
          <h1 className="text-2xl font-semibold text-[#24313D]">Scorer Dashboard</h1>
          <p className="text-sm text-[#667085] mt-1">
            Record validated match scores, confirm final winners, and advance bracket slots
            automatically. Completed results are locked.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshConnectionAndData()}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#486581] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#F7F9FC] shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Queue
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Live Matches"
          value={matches.filter((m) => m.status === 'live').length}
          helper="Actively scored"
          accent="navy"
        />
        <StatCard
          label="Awaiting Start"
          value={matches.filter((m) => m.status === 'upcoming').length}
          helper="Ready to go live"
          accent="slate"
        />
        <StatCard
          label="Completed Results"
          value={completedMatches.length}
          helper="Locked & synced"
          accent="green"
        />
        <StatCard
          label="Walkovers Logged"
          value={matches.filter((m) => m.status === 'walkover').length}
          helper="Opponent withdrawal"
        />
      </div>

      {actionableMatches.length === 0 ? (
        <EmptyState
          title="No matches pending score updates"
          description="Generate a bracket from the Organiser Dashboard to populate the scorer queue."
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Queue */}
          <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[#EDF2F7] bg-[#F7F9FC]">
              <h2 className="text-sm font-semibold text-[#24313D]">
                Matches Requiring Updates ({actionableMatches.length})
              </h2>
            </div>
            <div className="divide-y divide-[#EDF2F7] max-h-[520px] overflow-y-auto">
              {actionableMatches.map((m) => {
                const active = selectedMatch?.id === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedId(m.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors space-y-1.5 ${
                      active ? 'bg-[#EDF2F7]' : 'hover:bg-[#F7F9FC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-[#243B53]">
                        {m.code} · {m.sport}
                      </span>
                      <StatusBadge status={m.status} />
                    </div>
                    <p className="text-sm font-medium text-[#24313D] truncate">
                      {m.teamA.name} vs {m.teamB.name}
                    </p>
                    <p className="text-[11px] text-[#7B8794] tabular-nums">
                      {m.round} · {m.scheduledDate} · {m.scheduledTime}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Score Console */}
          {selectedMatch && (
            <div className="xl:col-span-2 bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EDF2F7] pb-4">
                <div>
                  <p className="text-xs text-[#667085]">
                    {tournamentMap.get(selectedMatch.tournamentId)} · {selectedMatch.round}
                  </p>
                  <h2 className="text-xl font-semibold text-[#24313D] mt-0.5">
                    {selectedMatch.teamA.name} vs {selectedMatch.teamB.name}
                  </h2>
                </div>
                <StatusBadge status={selectedMatch.status} />
              </div>

              {feedback && (
                <div
                  className={`px-3.5 py-2.5 rounded-md border text-xs font-medium ${
                    feedback.type === 'success'
                      ? 'bg-[#EDF5F2] border-[#BDD7CD] text-[#295E4B]'
                      : 'bg-[#FCEEEE] border-[#EBC8C8] text-[#A63232]'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Team A */}
                <div className="bg-[#F7F9FC] border border-[#E2E8F0] rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-[#24313D]">
                      {selectedMatch.teamA.name}
                    </span>
                    <span className="font-mono text-[11px] text-[#7B8794]">
                      {selectedMatch.teamA.shortName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setScoreA((v) => Math.max(0, v - 1))}
                      className="w-10 h-10 rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F0F4F8] flex items-center justify-center text-[#24313D]"
                      aria-label={`Decrease score for ${selectedMatch.teamA.name}`}
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      value={scoreA}
                      onChange={(e) => setScoreA(Math.max(0, Number(e.target.value)))}
                      className="w-24 text-center text-2xl font-mono font-semibold tabular-nums bg-white border border-[#CBD5E1] rounded-md py-1.5 text-[#24313D]"
                    />
                    <button
                      type="button"
                      onClick={() => setScoreA((v) => v + 1)}
                      className="w-10 h-10 rounded-md bg-[#243B53] text-white hover:bg-[#1C2F43] flex items-center justify-center"
                      aria-label={`Increase score for ${selectedMatch.teamA.name}`}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={subA}
                    onChange={(e) => setSubA(e.target.value)}
                    placeholder="Overs / Map / Sets (optional)"
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md font-mono text-[#24313D]"
                  />
                </div>

                {/* Team B */}
                <div className="bg-[#F7F9FC] border border-[#E2E8F0] rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-[#24313D]">
                      {selectedMatch.teamB.name}
                    </span>
                    <span className="font-mono text-[11px] text-[#7B8794]">
                      {selectedMatch.teamB.shortName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setScoreB((v) => Math.max(0, v - 1))}
                      className="w-10 h-10 rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F0F4F8] flex items-center justify-center text-[#24313D]"
                      aria-label={`Decrease score for ${selectedMatch.teamB.name}`}
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      value={scoreB}
                      onChange={(e) => setScoreB(Math.max(0, Number(e.target.value)))}
                      className="w-24 text-center text-2xl font-mono font-semibold tabular-nums bg-white border border-[#CBD5E1] rounded-md py-1.5 text-[#24313D]"
                    />
                    <button
                      type="button"
                      onClick={() => setScoreB((v) => v + 1)}
                      className="w-10 h-10 rounded-md bg-[#243B53] text-white hover:bg-[#1C2F43] flex items-center justify-center"
                      aria-label={`Increase score for ${selectedMatch.teamB.name}`}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={subB}
                    onChange={(e) => setSubB(e.target.value)}
                    placeholder="Overs / Map / Sets (optional)"
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md font-mono text-[#24313D]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#24313D] mb-1">
                    Period / Phase Label
                  </label>
                  <input
                    type="text"
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                    placeholder="e.g., 2nd Inn · 8.1 ov"
                    className="w-full px-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#24313D] mb-1">
                    Result / Tiebreak Note
                  </label>
                  <input
                    type="text"
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Required if scores are tied (e.g., Super Over)"
                    className="w-full px-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#EDF2F7]">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSave()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43] disabled:opacity-50"
                >
                  <Save className="w-4 h-4" /> Save Score
                </button>
                {selectedMatch.status === 'upcoming' && (
                  <button
                    type="button"
                    disabled={busy || !selectedMatch.teamA.teamId || !selectedMatch.teamB.teamId}
                    onClick={() => void handleSave('live')}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#A63232] text-white rounded-md hover:bg-[#8A2929] disabled:opacity-50"
                  >
                    <Play className="w-4 h-4" /> Mark Live
                  </button>
                )}
              </div>

              {/* Finalize & advance winner */}
              {selectedMatch.teamA.teamId && selectedMatch.teamB.teamId && (
                <div className="bg-[#F0F4F8] border border-[#CBD5E1] rounded-lg p-4 space-y-3">
                  <p className="text-xs font-medium text-[#24313D] flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#3B8068]" /> Confirm Result &amp;
                    Advance Winner (scores are saved atomically)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy || scoreB > scoreA}
                      onClick={() =>
                        void handleFinalize(selectedMatch.teamA.teamId!, selectedMatch.teamA.name)
                      }
                      className="px-3.5 py-2 text-xs font-medium bg-[#3B8068] text-white rounded-md hover:bg-[#295E4B] disabled:opacity-45"
                    >
                      Declare {selectedMatch.teamA.name} Winner
                    </button>
                    <button
                      type="button"
                      disabled={busy || scoreA > scoreB}
                      onClick={() =>
                        void handleFinalize(selectedMatch.teamB.teamId!, selectedMatch.teamB.name)
                      }
                      className="px-3.5 py-2 text-xs font-medium bg-[#3B8068] text-white rounded-md hover:bg-[#295E4B] disabled:opacity-45"
                    >
                      Declare {selectedMatch.teamB.name} Winner
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleWalkover(selectedMatch.teamA.teamId!, selectedMatch.teamA.name)
                      }
                      className="px-3 py-2 text-xs font-medium bg-white border border-[#CBD5E1] text-[#24313D] rounded-md hover:bg-[#F7F9FC] disabled:opacity-50"
                    >
                      Walkover ({selectedMatch.teamA.shortName})
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleWalkover(selectedMatch.teamB.teamId!, selectedMatch.teamB.name)
                      }
                      className="px-3 py-2 text-xs font-medium bg-white border border-[#CBD5E1] text-[#24313D] rounded-md hover:bg-[#F7F9FC] disabled:opacity-50"
                    >
                      Walkover ({selectedMatch.teamB.shortName})
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Recently completed table (immutable locked results) */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EDF2F7]">
          <h2 className="text-base font-semibold text-[#24313D]">
            Recently Completed (Locked History)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F7F9FC] text-xs font-medium text-[#667085] border-b border-[#E2E8F0]">
              <tr>
                <th className="px-4 py-3">Match</th>
                <th className="px-4 py-3">Teams</th>
                <th className="px-4 py-3 text-right">Final Score</th>
                <th className="px-4 py-3">Result Summary</th>
                <th className="px-4 py-3">Status</th>
                {currentRole === 'organiser' && (
                  <th className="px-4 py-3 text-right">Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2F7]">
              {completedMatches.length === 0 ? (
                <tr>
                  <td
                    colSpan={currentRole === 'organiser' ? 6 : 5}
                    className="px-4 py-8 text-center text-[#7B8794]"
                  >
                    No finalized matches yet.
                  </td>
                </tr>
              ) : (
                completedMatches.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F7F9FC]">
                    <td className="px-4 py-3 font-mono text-xs font-medium text-[#243B53]">
                      {m.code}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#24313D]">
                      {m.teamA.name} vs {m.teamB.name}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#24313D]">
                      {m.teamA.score} – {m.teamB.score}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#667085]">
                      {m.scoreSummary}
                      {m.correctionReason && (
                        <span className="block text-[11px] text-[#92600A] mt-0.5">
                          v{m.resultVersion} · Corrected: {m.correctionReason}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={m.status} />
                    </td>
                    {currentRole === 'organiser' && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openCorrection(m)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#243B53] border border-[#CBD5E1] bg-white rounded hover:bg-[#F7F9FC]"
                        >
                          <Edit3 className="w-3 h-3" /> Correct
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Organiser Result Correction Modal */}
      {correctingMatch && (
        <div className="fixed inset-0 z-50 bg-[#24313D]/40 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleConfirmCorrection(e)}
            className="bg-white border border-[#E2E8F0] rounded-lg max-w-md w-full p-6 space-y-4 shadow-lg"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#EDF2F7] pb-3">
              <div>
                <p className="text-xs font-mono font-medium text-[#486581]">
                  {correctingMatch.code} · Organiser Correction
                </p>
                <h3 className="text-lg font-semibold text-[#243B53]">Correct Match Result</h3>
              </div>
              <button
                type="button"
                onClick={() => setCorrectingMatch(null)}
                className="p-1 text-[#7B8794] hover:text-[#24313D]"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#667085]">
              Correcting a result safely recalculates fan prediction points and updates the live
              leaderboard. Changes are blocked if a downstream bracket match has already started.
            </p>

            {corrError && (
              <div className="px-3 py-2 rounded border border-[#EBC8C8] bg-[#FCEEEE] text-xs text-[#A63232]">
                {corrError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#24313D] mb-1">
                  {correctingMatch.teamA.shortName} Score
                </label>
                <input
                  type="number"
                  min={0}
                  value={corrScoreA}
                  onChange={(e) => setCorrScoreA(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#24313D] mb-1">
                  {correctingMatch.teamB.shortName} Score
                </label>
                <input
                  type="number"
                  min={0}
                  value={corrScoreB}
                  onChange={(e) => setCorrScoreB(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1">
                Corrected Official Winner
              </label>
              <select
                value={corrWinnerId}
                onChange={(e) => setCorrWinnerId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D]"
              >
                {correctingMatch.teamA.teamId && (
                  <option value={correctingMatch.teamA.teamId}>
                    {correctingMatch.teamA.name}
                  </option>
                )}
                {correctingMatch.teamB.teamId && (
                  <option value={correctingMatch.teamB.teamId}>
                    {correctingMatch.teamB.name}
                  </option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1">
                Correction Reason (Required)
              </label>
              <input
                type="text"
                required
                value={corrReason}
                onChange={(e) => setCorrReason(e.target.value)}
                placeholder="e.g., Official umpire scorecard revision"
                className="w-full px-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1">
                Tiebreak / Result Note (Optional)
              </label>
              <input
                type="text"
                value={corrSummary}
                onChange={(e) => setCorrSummary(e.target.value)}
                placeholder="Required only if corrected scores are tied"
                className="w-full px-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#EDF2F7]">
              <button
                type="button"
                onClick={() => setCorrectingMatch(null)}
                className="px-3.5 py-2 text-xs font-medium text-[#486581] border border-[#CBD5E1] rounded-md hover:bg-[#F7F9FC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43] disabled:opacity-50"
              >
                {busy ? 'Saving…' : 'Apply Correction & Recalculate'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
