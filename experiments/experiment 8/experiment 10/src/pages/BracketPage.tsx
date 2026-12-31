import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Award, CheckCircle2, GitBranch, Info, MapPin, RefreshCw, ShieldAlert, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { tournamentsApi } from '../services/api';
import { BracketTree } from '../components/BracketTree';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';
import type { ByeAssignment, Match, RoundRobinStanding } from '../types';

export const BracketPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    tournaments,
    matches,
    teams,
    currentRole,
    dbConnected,
    completeMatch,
    recordWalkover,
    generateBracket,
    refreshConnectionAndData,
  } = useApp();

  const tournamentsWithMatches = useMemo(
    () => tournaments.filter((t) => matches.some((m) => m.tournamentId === t.id)),
    [tournaments, matches]
  );

  const activeTournamentId =
    id && tournaments.some((t) => t.id === id)
      ? id
      : tournamentsWithMatches[0]?.id ?? tournaments[0]?.id;

  const activeTournament = tournaments.find((t) => t.id === activeTournamentId);
  const tournamentMatches = useMemo(
    () =>
      matches
        .filter((m) => m.tournamentId === activeTournamentId)
        .sort((a, b) => (a.roundNumber ?? 1) - (b.roundNumber ?? 1) || a.bracketSlot - b.bracketSlot),
    [matches, activeTournamentId]
  );

  const [viewMode, setViewMode] = useState<'tree' | 'list'>('tree');
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  // Server-computed Round-Robin standings & byes
  const [serverStandings, setServerStandings] = useState<RoundRobinStanding[]>([]);
  const [serverByes, setServerByes] = useState<ByeAssignment[]>([]);

  useEffect(() => {
    if (!activeTournament || !dbConnected) {
      setServerStandings([]);
      setServerByes(activeTournament?.byes ?? []);
      return;
    }
    let cancelled = false;
    tournamentsApi
      .standings(activeTournament.id)
      .then((res) => {
        if (cancelled) return;
        setServerStandings(res.standings);
        setServerByes(res.byes.length > 0 ? res.byes : activeTournament.byes ?? []);
      })
      .catch(() => {
        if (!cancelled) {
          setServerStandings([]);
          setServerByes(activeTournament.byes ?? []);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeTournament?.id, dbConnected, tournamentMatches.length]);

  const selectedMatch: Match | null =
    tournamentMatches.find((m) => m.id === selectedMatchId) ?? null;

  const canManageBracket = currentRole === 'organiser' || currentRole === 'scorer';
  const isOrganiser = currentRole === 'organiser';

  const approvedCount = useMemo(
    () =>
      activeTournament
        ? teams.filter((tm) => tm.tournamentId === activeTournament.id && tm.status === 'approved')
            .length
        : 0,
    [teams, activeTournament]
  );

  const displayedByes = serverByes.length > 0 ? serverByes : activeTournament?.byes ?? [];

  const handleTournamentChange = (newId: string) => {
    setSelectedMatchId(null);
    navigate(`/tournaments/${newId}/bracket`);
  };

  const handleGenerateNow = async () => {
    if (!activeTournament) return;
    setGenerating(true);
    await generateBracket(activeTournament.id, {
      startDate: activeTournament.startDate ? `${activeTournament.startDate}T09:00:00` : undefined,
      matchDurationMinutes: activeTournament.matchDurationMinutes ?? 60,
      breakMinutes: activeTournament.breakMinutes ?? 15,
      venue: activeTournament.venue,
      replaceExisting: tournamentMatches.length > 0,
    });
    setGenerating(false);
  };

  return (
    <div className="space-y-6">
      {/* Header & selector */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#24313D]">
            Interactive Tournament Bracket
          </h1>
          <p className="text-sm text-[#667085] mt-1">
            View dynamic knockout brackets, bye advancements, round-robin fixtures, and server
            standings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select tournament bracket"
            value={activeTournamentId ?? ''}
            onChange={(e) => handleTournamentChange(e.target.value)}
            className="px-3 py-2 text-sm font-medium bg-white border border-[#CBD5E1] rounded-md text-[#24313D] focus:outline-none focus:ring-2 focus:ring-[#243B53]/20 focus:border-[#243B53]"
          >
            {tournaments.length === 0 ? (
              <option value="">No tournaments available</option>
            ) : (
              tournaments.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.format})
                </option>
              ))
            )}
          </select>

          <button
            type="button"
            onClick={() => void refreshConnectionAndData()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#486581] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#F7F9FC]"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>

          {activeTournament?.format === 'Knockout' && (
            <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-md">
              <button
                type="button"
                onClick={() => setViewMode('tree')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                  viewMode === 'tree'
                    ? 'bg-white text-[#243B53] shadow-xs'
                    : 'text-[#667085] hover:text-[#24313D]'
                }`}
              >
                Bracket Tree
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                  viewMode === 'list'
                    ? 'bg-white text-[#243B53] shadow-xs'
                    : 'text-[#667085] hover:text-[#24313D]'
                }`}
              >
                Match List
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Tournament strip */}
      {activeTournament && (
        <div className="bg-white border border-[#E2E8F0] rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex flex-wrap items-center gap-2 text-[#667085]">
            <span className="font-semibold text-[#24313D]">{activeTournament.name}</span>
            <span aria-hidden="true">·</span>
            <span>{activeTournament.sport}</span>
            <span aria-hidden="true">·</span>
            <span>{activeTournament.format}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{approvedCount} approved teams</span>
            {activeTournament.startDate && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{activeTournament.startDate}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-3">
            <StatusBadge status={activeTournament.status} />
            {isOrganiser && approvedCount >= 2 && activeTournament.status !== 'completed' && (
              <button
                type="button"
                disabled={generating}
                onClick={() => void handleGenerateNow()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43] disabled:opacity-50"
              >
                <GitBranch className="w-3.5 h-3.5" />
                {generating
                  ? 'Generating…'
                  : tournamentMatches.length > 0
                    ? 'Regenerate Fixtures'
                    : 'Generate Bracket'}
              </button>
            )}
            <Link
              to={`/tournaments/${activeTournament.id}`}
              className="text-xs font-medium text-[#243B53] hover:underline whitespace-nowrap"
            >
              Details
            </Link>
          </div>
        </div>
      )}

      {/* Main bracket or round-robin view */}
      {!activeTournament ? (
        <EmptyState
          title="No tournament selected"
          description="Create a tournament in the Organiser Dashboard to generate brackets."
        />
      ) : activeTournament.format === 'Round-Robin' ? (
        <div className="space-y-6">
          <div className="bg-[#F0F4F8] border border-[#CBD5E1] rounded-md px-4 py-3 text-xs text-[#24313D] flex items-center gap-2">
            <Info className="w-4 h-4 shrink-0 text-[#486581]" />
            <span>
              <strong>Round-Robin</strong> league generated with the circle method — every approved
              team plays every other team once with zero duplicates. Win = 3 pts, Draw = 1 pt.
            </span>
          </div>

          {/* Server-computed Standings Table */}
          <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#EDF2F7] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#24313D]">League Standings</h2>
              <span className="text-xs text-[#7B8794] tabular-nums">
                {serverStandings.length} teams
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F7F9FC] text-xs font-medium text-[#667085] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Team</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3 text-right">P</th>
                    <th className="px-4 py-3 text-right">W</th>
                    <th className="px-4 py-3 text-right">D</th>
                    <th className="px-4 py-3 text-right">L</th>
                    <th className="px-4 py-3 text-right">Diff</th>
                    <th className="px-4 py-3 text-right">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2F7]">
                  {serverStandings.length > 0 ? (
                    serverStandings.map((row, idx) => (
                      <tr key={row.teamId} className="hover:bg-[#F7F9FC]">
                        <td className="px-4 py-3 font-mono tabular-nums text-[#7B8794]">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3 font-medium text-[#24313D]">{row.name}</td>
                        <td className="px-4 py-3 text-[#667085]">{row.department}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{row.played}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{row.wins}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{row.draws}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{row.losses}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#667085]">
                          {row.diff > 0 ? `+${row.diff}` : row.diff}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-[#243B53] tabular-nums">
                          {row.points}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-[#7B8794]">
                        No approved teams in this league yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Round-Robin Fixtures */}
          {tournamentMatches.length > 0 ? (
            <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#EDF2F7] flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#24313D]">
                  Generated Fixtures ({tournamentMatches.length})
                </h2>
                {displayedByes.length > 0 && (
                  <span className="text-xs text-[#486581]">
                    Odd team count: 1 rest bye per round
                  </span>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F7F9FC] text-xs font-medium text-[#667085] border-b border-[#E2E8F0]">
                    <tr>
                      <th className="px-4 py-3">Match</th>
                      <th className="px-4 py-3">Round</th>
                      <th className="px-4 py-3">Pairing</th>
                      <th className="px-4 py-3 text-right">Score</th>
                      <th className="px-4 py-3">Schedule</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF2F7]">
                    {tournamentMatches.map((m) => (
                      <tr
                        key={m.id}
                        onClick={() => setSelectedMatchId(m.id)}
                        className="hover:bg-[#F7F9FC] cursor-pointer transition-colors"
                      >
                        <td className="px-4 py-3 font-mono text-xs font-medium text-[#243B53]">
                          {m.code}
                        </td>
                        <td className="px-4 py-3 text-[#667085]">{m.round}</td>
                        <td className="px-4 py-3 font-medium text-[#24313D]">
                          {m.teamA.name} vs {m.teamB.name}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {m.status === 'upcoming' ? '—' : `${m.teamA.score} – ${m.teamB.score}`}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#667085] tabular-nums">
                          {m.scheduledDate} · {m.scheduledTime}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={m.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <EmptyState
              title="Round-robin fixtures not generated yet"
              description={
                approvedCount >= 2
                  ? 'All approved teams are ready. Generate fixtures to schedule every unique pairing once.'
                  : 'Approve at least 2 teams in the Teams tab or Organiser Dashboard before generating fixtures.'
              }
              actionLabel={isOrganiser && approvedCount >= 2 ? 'Generate Fixtures' : 'Manage Teams'}
              onAction={
                isOrganiser && approvedCount >= 2
                  ? () => void handleGenerateNow()
                  : () => navigate('/teams')
              }
            />
          )}
        </div>
      ) : tournamentMatches.length === 0 ? (
        <EmptyState
          title="Bracket not generated yet"
          description={
            approvedCount >= 2
              ? `${approvedCount} approved teams are ready for bracket generation.`
              : `Approve at least 2 teams (currently ${approvedCount}) before generating the knockout bracket.`
          }
          actionLabel={isOrganiser && approvedCount >= 2 ? 'Generate Bracket' : 'Manage Teams'}
          onAction={
            isOrganiser && approvedCount >= 2
              ? () => void handleGenerateNow()
              : () => navigate('/teams')
          }
        />
      ) : viewMode === 'tree' ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4 text-xs text-[#667085]">
            <span className="flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-[#3B8068]" />
              Green highlight indicates confirmed match winner advancing to the next round.
            </span>
            <span className="text-[#7B8794]">
              {canManageBracket
                ? `Signed in as ${currentRole}: click a match to confirm result or record walkover.`
                : 'Sign in as Organiser or Scorer to confirm results.'}
            </span>
          </div>
          <BracketTree
            matches={tournamentMatches}
            byes={displayedByes}
            selectedMatchId={selectedMatchId}
            onSelectMatch={(m) => setSelectedMatchId(m.id)}
          />
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F7F9FC] text-xs font-medium text-[#667085] border-b border-[#E2E8F0]">
                <tr>
                  <th className="px-4 py-3">Match</th>
                  <th className="px-4 py-3">Round</th>
                  <th className="px-4 py-3">Fixture</th>
                  <th className="px-4 py-3 text-right">Score</th>
                  <th className="px-4 py-3">Schedule</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2F7]">
                {tournamentMatches.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => setSelectedMatchId(m.id)}
                    className="hover:bg-[#F7F9FC] cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-medium text-[#243B53]">
                      {m.code}
                    </td>
                    <td className="px-4 py-3 text-[#667085]">{m.round}</td>
                    <td className="px-4 py-3 font-medium text-[#24313D]">
                      {m.teamA.name} vs {m.teamB.name}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {m.status === 'upcoming' ? '—' : `${m.teamA.score} – ${m.teamB.score}`}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#667085] tabular-nums">
                      {m.scheduledDate} · {m.scheduledTime}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={m.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Selected match detail panel */}
      {selectedMatch && (
        <section className="bg-white border border-[#243B53]/40 rounded-lg p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-[#EDF2F7] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-[#667085]">
                <span className="font-mono font-medium text-[#243B53]">
                  {selectedMatch.code}
                </span>
                <span aria-hidden="true">·</span>
                <span>{selectedMatch.round}</span>
                <span aria-hidden="true">·</span>
                <StatusBadge status={selectedMatch.status} />
              </div>
              <h2 className="text-xl font-semibold text-[#24313D]">
                {selectedMatch.teamA.name} vs {selectedMatch.teamB.name}
              </h2>
              <p className="text-xs text-[#667085] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#486581]" />
                {selectedMatch.venue} · {selectedMatch.scheduledDate} at{' '}
                {selectedMatch.scheduledTime}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedMatchId(null)}
              className="p-1.5 rounded-md text-[#667085] hover:bg-[#F0F4F8]"
              aria-label="Close match details"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[selectedMatch.teamA, selectedMatch.teamB].map((side, idx) => {
              const isWinner =
                selectedMatch.winnerTeamId && selectedMatch.winnerTeamId === side.teamId;
              return (
                <div
                  key={idx}
                  className={`rounded-lg border p-4 flex items-center justify-between gap-3 ${
                    isWinner
                      ? 'bg-[#EDF5F2] border-[#BDD7CD]'
                      : 'bg-[#F7F9FC] border-[#E2E8F0]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs text-[#7B8794]">{side.shortName}</p>
                    <p className="font-semibold text-base text-[#24313D] truncate">{side.name}</p>
                    {side.subScore && (
                      <p className="text-xs font-mono text-[#667085] mt-0.5">{side.subScore}</p>
                    )}
                    {isWinner && (
                      <p className="text-xs font-medium text-[#295E4B] mt-1 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Match Winner
                      </p>
                    )}
                  </div>
                  <div
                    className={`text-2xl font-mono font-semibold tabular-nums ${
                      isWinner ? 'text-[#295E4B]' : 'text-[#24313D]'
                    }`}
                  >
                    {selectedMatch.status === 'upcoming' && side.score === 0 ? '—' : side.score}
                  </div>
                </div>
              );
            })}
          </div>

          {selectedMatch.scoreSummary && (
            <p className="text-sm text-[#24313D] bg-[#F0F4F8] rounded-md px-4 py-2.5">
              {selectedMatch.scoreSummary}
            </p>
          )}

          {canManageBracket &&
            selectedMatch.status !== 'completed' &&
            selectedMatch.status !== 'walkover' &&
            selectedMatch.teamA.teamId &&
            selectedMatch.teamB.teamId && (
              <div className="pt-4 border-t border-[#EDF2F7] space-y-3">
                <p className="text-xs font-semibold text-[#243B53] flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4" /> Match Progression Controls ({currentRole})
                </p>
                <p className="text-xs text-[#667085]">
                  Use the Scorer Dashboard to record final scores before declaring a winner, or
                  record an official walkover below.
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <Link
                    to="/scorer"
                    className="px-3.5 py-2 text-xs font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43]"
                  >
                    Open Scorer Console
                  </Link>
                  <button
                    type="button"
                    onClick={() =>
                      void completeMatch(
                        selectedMatch.id,
                        selectedMatch.teamA.teamId!,
                        `Result confirmed via bracket console — ${selectedMatch.teamA.name} won`
                      )
                    }
                    className="px-3.5 py-2 text-xs font-medium bg-[#3B8068] text-white rounded-md hover:bg-[#295E4B]"
                  >
                    Confirm {selectedMatch.teamA.shortName} Win
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void completeMatch(
                        selectedMatch.id,
                        selectedMatch.teamB.teamId!,
                        `Result confirmed via bracket console — ${selectedMatch.teamB.name} won`
                      )
                    }
                    className="px-3.5 py-2 text-xs font-medium bg-[#3B8068] text-white rounded-md hover:bg-[#295E4B]"
                  >
                    Confirm {selectedMatch.teamB.shortName} Win
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void recordWalkover(
                        selectedMatch.id,
                        selectedMatch.teamA.teamId!,
                        `Walkover awarded to ${selectedMatch.teamA.name}`
                      )
                    }
                    className="px-3.5 py-2 text-xs font-medium bg-[#FEF7E6] text-[#92600A] border border-[#EBD59E] rounded-md hover:bg-[#F8ECCB]"
                  >
                    Walkover ({selectedMatch.teamA.shortName})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void recordWalkover(
                        selectedMatch.id,
                        selectedMatch.teamB.teamId!,
                        `Walkover awarded to ${selectedMatch.teamB.name}`
                      )
                    }
                    className="px-3.5 py-2 text-xs font-medium bg-[#FEF7E6] text-[#92600A] border border-[#EBD59E] rounded-md hover:bg-[#F8ECCB]"
                  >
                    Walkover ({selectedMatch.teamB.shortName})
                  </button>
                </div>
              </div>
            )}
        </section>
      )}
    </div>
  );
};
