import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  Edit3,
  GitBranch,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { matchesApi } from '../services/api';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { CreateTournamentModal } from '../components/CreateTournamentModal';
import type { Match, ScheduleConflict, Tournament } from '../types';

export const OrganiserDashboardPage: React.FC = () => {
  const {
    tournaments,
    teams,
    matches,
    updateTeamStatus,
    updateTournamentStatus,
    generateBracket,
    updateMatchSchedule,
    refreshConnectionAndData,
  } = useApp();

  const [showCreate, setShowCreate] = useState(false);
  const [editingTournament, setEditingTournament] = useState<Tournament | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [bracketFeedback, setBracketFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Schedule Guard inline editor state
  const [editingMatch, setEditingMatch] = useState<Match | null>(null);
  const [editStart, setEditStart] = useState('');
  const [editDuration, setEditDuration] = useState(60);
  const [editVenue, setEditVenue] = useState('');
  const [conflictResult, setConflictResult] = useState<{
    hasConflict: boolean;
    conflicts: ScheduleConflict[];
  } | null>(null);
  const [checkingConflict, setCheckingConflict] = useState(false);
  const [savingSchedule, setSavingSchedule] = useState(false);

  const pendingTeams = teams.filter((tm) => tm.status === 'pending');
  const upcomingMatches = matches.filter((m) => m.status === 'upcoming' || m.status === 'live');
  const tournamentMap = useMemo(
    () => new Map(tournaments.map((t) => [t.id, t.name])),
    [tournaments]
  );

  // Compute real venue utilization & active overlap stats from loaded matches
  const scheduleStats = useMemo(() => {
    const venueCounts = new Map<string, number>();
    let activeOverlaps = 0;
    const active = matches.filter((m) => m.status === 'upcoming' || m.status === 'live');

    for (const m of active) {
      venueCounts.set(m.venue, (venueCounts.get(m.venue) ?? 0) + 1);
    }

    for (let i = 0; i < active.length; i++) {
      const a = active[i];
      if (!a.scheduledStartIso) continue;
      const aStart = new Date(a.scheduledStartIso).getTime();
      const aEnd = aStart + (a.durationMinutes ?? 60) * 60_000;
      const aTeams = [a.teamA.teamId, a.teamB.teamId].filter(Boolean) as string[];

      for (let j = i + 1; j < active.length; j++) {
        const b = active[j];
        if (!b.scheduledStartIso) continue;
        const bStart = new Date(b.scheduledStartIso).getTime();
        const bEnd = bStart + (b.durationMinutes ?? 60) * 60_000;
        if (!(aStart < bEnd && bStart < aEnd)) continue;
        const bTeams = [b.teamA.teamId, b.teamB.teamId].filter(Boolean) as string[];
        if (aTeams.some((id) => bTeams.includes(id))) {
          activeOverlaps++;
        }
      }
    }

    return {
      activeCount: active.length,
      activeOverlaps,
      topVenues: Array.from(venueCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4),
    };
  }, [matches]);

  const approvedCountFor = (tournamentId: string) =>
    teams.filter((tm) => tm.tournamentId === tournamentId && tm.status === 'approved').length;

  const matchCountFor = (tournamentId: string) =>
    matches.filter((m) => m.tournamentId === tournamentId).length;

  const handleGenerate = async (t: Tournament, replaceExisting = false) => {
    setBracketFeedback(null);
    setGeneratingId(t.id);
    const res = await generateBracket(t.id, {
      startDate: t.startDate ? `${t.startDate}T09:00:00` : undefined,
      matchDurationMinutes: t.matchDurationMinutes ?? 60,
      breakMinutes: t.breakMinutes ?? 15,
      venue: t.venue,
      replaceExisting,
    });
    setGeneratingId(null);

    if (res.ok) {
      setBracketFeedback({
        type: 'success',
        text: res.message || `Generated ${res.matchCount} fixtures for ${t.name}.`,
      });
    } else {
      setBracketFeedback({
        type: 'error',
        text: res.reason || 'Could not generate bracket.',
      });
    }
  };

  const toLocalDateTimeInput = (isoString: string): string => {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const openReschedule = (m: Match) => {
    setEditingMatch(m);
    const localVal = m.scheduledStartIso ? toLocalDateTimeInput(m.scheduledStartIso) : '';
    setEditStart(localVal);
    setEditDuration(m.durationMinutes ?? 60);
    setEditVenue(m.venue);
    setConflictResult(null);
  };

  const handleCheckConflicts = async () => {
    if (!editingMatch || !editStart) return;
    setCheckingConflict(true);
    try {
      const res = await matchesApi.checkConflicts({
        teamAId: editingMatch.teamA.teamId,
        teamBId: editingMatch.teamB.teamId,
        scheduledStart: new Date(editStart).toISOString(),
        durationMinutes: editDuration,
        venue: editVenue,
        excludeMatchId: editingMatch.id,
      });
      setConflictResult({ hasConflict: res.hasConflict, conflicts: res.conflicts });
    } catch (err) {
      setConflictResult({
        hasConflict: true,
        conflicts: [
          {
            type: 'team_overlap',
            severity: 'error',
            message: err instanceof Error ? err.message : 'Unable to run conflict check.',
            conflictingMatchCode: '—',
            conflictingStart: '',
            conflictingEnd: '',
          },
        ],
      });
    } finally {
      setCheckingConflict(false);
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMatch || !editStart) return;
    setSavingSchedule(true);
    const res = await updateMatchSchedule(editingMatch.id, {
      scheduledStart: new Date(editStart).toISOString(),
      durationMinutes: Number(editDuration) || 60,
      venue: editVenue.trim(),
    });
    setSavingSchedule(false);
    if (res.ok) {
      setEditingMatch(null);
      setConflictResult(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <p className="text-xs font-medium text-[#486581] mb-1">
            Organiser Workspace
          </p>
          <h1 className="text-2xl font-semibold text-[#24313D]">Organiser Dashboard</h1>
          <p className="text-sm text-[#667085] mt-1">
            Create &amp; edit tournaments, review captain rosters, generate brackets, and guard
            schedules.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refreshConnectionAndData()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#486581] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#F7F9FC]"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingTournament(null);
              setShowCreate(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43] transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Create Tournament
          </button>
        </div>
      </div>

      {bracketFeedback && (
        <div
          className={`px-4 py-3 rounded-lg border text-xs font-medium flex items-center justify-between gap-3 ${
            bracketFeedback.type === 'success'
              ? 'bg-[#EDF5F2] border-[#BDD7CD] text-[#295E4B]'
              : 'bg-[#FCEEEE] border-[#EBC8C8] text-[#A63232]'
          }`}
        >
          <span>{bracketFeedback.text}</span>
          <button
            type="button"
            onClick={() => setBracketFeedback(null)}
            className="p-1 hover:opacity-70"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Tournaments"
          value={tournaments.length}
          helper={`${tournaments.filter((t) => t.status === 'live').length} live · ${tournaments.filter((t) => t.status === 'upcoming').length} upcoming`}
          accent="navy"
        />
        <StatCard
          label="Team Registrations"
          value={teams.length}
          helper={`${teams.filter((tm) => tm.status === 'approved').length} approved squads`}
          accent="green"
        />
        <StatCard
          label="Pending Approvals"
          value={pendingTeams.length}
          helper="Needs captain review"
          accent="slate"
        />
        <StatCard
          label="Active Fixtures"
          value={scheduleStats.activeCount}
          helper={
            scheduleStats.activeOverlaps === 0
              ? 'Zero team overlaps'
              : `${scheduleStats.activeOverlaps} overlap(s) found`
          }
        />
      </div>

      {/* Pending approvals & Schedule Guard */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EDF2F7] flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#24313D]">Pending Team Approvals</h2>
              <p className="text-xs text-[#667085]">
                Only approved teams enter generated knockout or round-robin brackets.
              </p>
            </div>
            <Link
              to="/teams"
              className="text-xs font-medium text-[#243B53] hover:underline whitespace-nowrap"
            >
              All teams
            </Link>
          </div>

          {pendingTeams.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#667085]">
              All submitted team registrations have been reviewed.
            </div>
          ) : (
            <div className="divide-y divide-[#EDF2F7]">
              {pendingTeams.map((tm) => (
                <div
                  key={tm.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F7F9FC]"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-medium text-sm text-[#24313D]">
                      {tm.name}{' '}
                      <span className="font-mono text-[11px] font-normal text-[#7B8794]">
                        ({tm.shortName})
                      </span>
                    </p>
                    <p className="text-xs text-[#667085]">
                      {tournamentMap.get(tm.tournamentId)} · {tm.department}
                    </p>
                    <p className="text-xs text-[#7B8794]">
                      Captain: {tm.captainName} ({tm.captainRollNo}) · {tm.players.length} players
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void updateTeamStatus(tm.id, 'approved')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#3B8068] text-white rounded-md hover:bg-[#295E4B]"
                    >
                      <Check className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void updateTeamStatus(tm.id, 'rejected')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#FCEEEE] text-[#A63232] border border-[#EBC8C8] rounded-md hover:bg-[#F8DDDD]"
                    >
                      <X className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Live Schedule Guard */}
        <aside className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-3">
            <div
              className={`flex items-center gap-2 text-sm font-semibold ${
                scheduleStats.activeOverlaps === 0 ? 'text-[#295E4B]' : 'text-[#A63232]'
              }`}
            >
              {scheduleStats.activeOverlaps === 0 ? (
                <ShieldCheck className="w-4 h-4 text-[#3B8068]" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-[#A63232]" />
              )}
              Schedule Guard Status
            </div>
            <p className="text-xs text-[#667085] leading-relaxed">
              {scheduleStats.activeOverlaps === 0
                ? `No overlapping team time slots detected across ${scheduleStats.activeCount} active fixture(s).`
                : `${scheduleStats.activeOverlaps} overlapping team slot(s) detected. Reschedule fixtures below to resolve clashes.`}
            </p>
            <div className="pt-2 border-t border-[#EDF2F7] space-y-2 text-xs">
              {scheduleStats.topVenues.length > 0 ? (
                scheduleStats.topVenues.map(([venue, count]) => (
                  <div key={venue} className="flex justify-between gap-2">
                    <span className="text-[#667085] truncate">{venue}</span>
                    <span className="font-mono font-medium text-[#24313D] tabular-nums shrink-0">
                      {count} active
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-[#7B8794] italic">No active venue slots booked yet.</p>
              )}
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#24313D]">Quick Actions</h3>
            <div className="space-y-2 text-sm">
              <Link
                to="/brackets"
                className="flex items-center justify-between px-3 py-2 rounded-md border border-[#E2E8F0] text-[#24313D] hover:bg-[#F7F9FC] transition-colors"
              >
                <span className="inline-flex items-center gap-2 text-xs font-medium">
                  <GitBranch className="w-4 h-4 text-[#486581]" /> Manage Brackets
                </span>
                <ArrowRight className="w-4 h-4 text-[#7B8794]" />
              </Link>
              <Link
                to="/teams"
                className="flex items-center justify-between px-3 py-2 rounded-md border border-[#E2E8F0] text-[#24313D] hover:bg-[#F7F9FC] transition-colors"
              >
                <span className="inline-flex items-center gap-2 text-xs font-medium">
                  <Users className="w-4 h-4 text-[#486581]" /> Add Team Roster
                </span>
                <ArrowRight className="w-4 h-4 text-[#7B8794]" />
              </Link>
            </div>
          </div>
        </aside>
      </div>

      {/* Manage Tournaments table */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EDF2F7] flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#24313D]">Manage Tournaments</h2>
          <span className="text-xs text-[#7B8794] tabular-nums">{tournaments.length} total</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F7F9FC] text-xs font-medium text-[#667085] border-b border-[#E2E8F0]">
              <tr>
                <th className="px-4 py-3">Tournament</th>
                <th className="px-4 py-3">Sport / Format</th>
                <th className="px-4 py-3 text-right">Approved / Max</th>
                <th className="px-4 py-3">Dates</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2F7]">
              {tournaments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#7B8794]">
                    No tournaments created yet. Click Create Tournament to get started.
                  </td>
                </tr>
              ) : (
                tournaments.map((t) => {
                  const approved = approvedCountFor(t.id);
                  const existingMatches = matchCountFor(t.id);
                  const canGenerate = approved >= 2 && t.status !== 'completed';
                  return (
                    <tr key={t.id} className="hover:bg-[#F7F9FC]">
                      <td className="px-4 py-3 font-medium text-[#24313D]">
                        <Link to={`/tournaments/${t.id}`} className="hover:text-[#243B53]">
                          {t.name}
                        </Link>
                        <span className="block text-[11px] font-mono font-normal text-[#7B8794]">
                          {t.code}
                          {t.byes && t.byes.length > 0 ? ` · ${t.byes.length} bye(s)` : ''}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#667085]">
                        {t.sport} · {t.format}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#24313D]">
                        {approved} / {t.maxTeams}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#667085] tabular-nums whitespace-nowrap">
                        {t.startDate}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Change status for ${t.name}`}
                          value={t.status}
                          onChange={(e) =>
                            void updateTournamentStatus(
                              t.id,
                              e.target.value as 'live' | 'upcoming' | 'completed'
                            )
                          }
                          className="text-xs font-medium bg-[#F7F9FC] border border-[#CBD5E1] rounded px-2 py-1 text-[#24313D] focus:outline-none focus:ring-2 focus:ring-[#243B53]/20"
                        >
                          <option value="upcoming">Upcoming</option>
                          <option value="live">Live</option>
                          <option value="completed">Completed</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTournament(t);
                              setShowCreate(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#24313D] bg-white border border-[#CBD5E1] rounded hover:bg-[#F7F9FC]"
                          >
                            <Edit3 className="w-3 h-3" /> Edit
                          </button>
                          <button
                            type="button"
                            disabled={!canGenerate || generatingId === t.id}
                            onClick={() => void handleGenerate(t, existingMatches > 0)}
                            title={
                              approved < 2
                                ? 'Approve at least 2 teams first'
                                : existingMatches > 0
                                  ? 'Regenerate unplayed fixtures'
                                  : 'Generate bracket fixtures'
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#243B53] text-white rounded hover:bg-[#1C2F43] disabled:opacity-45"
                          >
                            <GitBranch className="w-3 h-3" />
                            {generatingId === t.id
                              ? 'Generating…'
                              : existingMatches > 0
                                ? 'Regenerate'
                                : 'Generate'}
                          </button>
                          <Link
                            to={`/tournaments/${t.id}/bracket`}
                            className="text-xs font-medium text-[#243B53] hover:underline px-1"
                          >
                            View
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Active Fixtures & Reschedule Guard */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EDF2F7] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#24313D]">
              Scheduled Fixtures (Schedule Guard)
            </h2>
            <p className="text-xs text-[#667085]">
              Check time conflicts before saving any rescheduled match slot.
            </p>
          </div>
          <span className="text-xs text-[#7B8794] tabular-nums">
            {upcomingMatches.length} active
          </span>
        </div>

        {upcomingMatches.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#7B8794]">
            No active fixtures scheduled yet. Generate a bracket above to populate fixtures.
          </div>
        ) : (
          <div className="divide-y divide-[#EDF2F7]">
            {upcomingMatches.slice(0, 12).map((m) => (
              <div
                key={m.id}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
              >
                <div>
                  <span className="font-mono text-xs font-medium text-[#243B53] mr-2">
                    {m.code}
                  </span>
                  <span className="font-medium text-[#24313D]">
                    {m.teamA.name} vs {m.teamB.name}
                  </span>
                  <span className="text-xs text-[#7B8794] ml-2">
                    ({m.round} · {m.venue})
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs tabular-nums text-[#667085]">
                  <span>
                    {m.scheduledDate} · {m.scheduledTime} ({m.durationMinutes ?? 60}m)
                  </span>
                  <StatusBadge status={m.status} />
                  {m.status === 'upcoming' && (
                    <button
                      type="button"
                      onClick={() => openReschedule(m)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#243B53] bg-white border border-[#CBD5E1] rounded hover:bg-[#F7F9FC]"
                    >
                      <CalendarClock className="w-3 h-3" /> Reschedule
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Reschedule Modal with Pre-Save Conflict Check */}
      {editingMatch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#24313D]/40"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveSchedule}
            className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-lg p-6 space-y-4 shadow-lg"
          >
            <div className="flex items-start justify-between border-b border-[#EDF2F7] pb-3">
              <div>
                <h3 className="text-lg font-semibold text-[#243B53]">
                  Reschedule {editingMatch.code}
                </h3>
                <p className="text-xs text-[#667085] mt-0.5">
                  {editingMatch.teamA.name} vs {editingMatch.teamB.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMatch(null)}
                className="p-1.5 rounded text-[#667085] hover:bg-[#F0F4F8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#24313D] mb-1">
                  Start Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  value={editStart}
                  onChange={(e) => {
                    setEditStart(e.target.value);
                    setConflictResult(null);
                  }}
                  required
                  className="w-full px-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#24313D] mb-1">
                  Duration (minutes)
                </label>
                <input
                  type="number"
                  min={15}
                  max={480}
                  value={editDuration}
                  onChange={(e) => {
                    setEditDuration(Number(e.target.value));
                    setConflictResult(null);
                  }}
                  className="w-full px-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D] tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1">Venue</label>
              <input
                type="text"
                value={editVenue}
                onChange={(e) => {
                  setEditVenue(e.target.value);
                  setConflictResult(null);
                }}
                required
                className="w-full px-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D]"
              />
            </div>

            {conflictResult && (
              <div
                className={`px-3.5 py-2.5 rounded-md border text-xs space-y-1 ${
                  conflictResult.hasConflict
                    ? 'bg-[#FCEEEE] border-[#EBC8C8] text-[#A63232]'
                    : conflictResult.conflicts.length > 0
                      ? 'bg-[#FEF7E6] border-[#EBD59E] text-[#92600A]'
                      : 'bg-[#EDF5F2] border-[#BDD7CD] text-[#295E4B]'
                }`}
              >
                {conflictResult.conflicts.length === 0 ? (
                  <p className="font-medium">No team or venue conflicts found for this slot.</p>
                ) : (
                  conflictResult.conflicts.map((c, idx) => (
                    <p key={idx} className="font-medium">
                      [{c.severity.toUpperCase()}] {c.message}
                    </p>
                  ))
                )}
              </div>
            )}

            <div className="pt-3 border-t border-[#EDF2F7] flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void handleCheckConflicts()}
                disabled={checkingConflict || !editStart}
                className="px-3 py-2 text-xs font-medium text-[#243B53] bg-[#EDF2F7] border border-[#CBD5E1] rounded-md hover:bg-[#E2E8F0] disabled:opacity-50"
              >
                {checkingConflict ? 'Checking…' : 'Check Conflicts'}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingMatch(null)}
                  className="px-4 py-2 text-xs font-medium text-[#486581] border border-[#CBD5E1] rounded-md hover:bg-[#F7F9FC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSchedule || Boolean(conflictResult?.hasConflict)}
                  className="px-4 py-2 text-xs font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43] disabled:opacity-50"
                >
                  {savingSchedule ? 'Saving…' : 'Save Schedule'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <CreateTournamentModal
        open={showCreate}
        editingTournament={editingTournament}
        onClose={() => {
          setShowCreate(false);
          setEditingTournament(null);
        }}
      />
    </div>
  );
};
