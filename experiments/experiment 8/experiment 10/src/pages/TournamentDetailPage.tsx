import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  GitBranch,
  MapPin,
  ShieldCheck,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';
import { MatchCard } from '../components/MatchCard';
import { EmptyState } from '../components/EmptyState';

export const TournamentDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { tournaments, teams, matches } = useApp();

  const tournament = tournaments.find((t) => t.id === id);

  if (!tournament) {
    return (
      <EmptyState
        title="Tournament not found"
        description="The tournament you are looking for may have been removed or the link is invalid."
        actionLabel="Back to Tournaments"
        onAction={() => navigate('/tournaments')}
      />
    );
  }

  const tournamentTeams = teams.filter((tm) => tm.tournamentId === tournament.id);
  const tournamentMatches = matches.filter((m) => m.tournamentId === tournament.id);
  const championTeam = tournament.championTeamId
    ? teams.find((tm) => tm.id === tournament.championTeamId)
    : undefined;

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/tournaments"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#243B53] hover:underline mb-3"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to all tournaments
        </Link>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#667085]">
                <span className="font-mono font-medium text-[#243B53]">{tournament.code}</span>
                <span aria-hidden="true">·</span>
                <span>{tournament.sport}</span>
                <span aria-hidden="true">·</span>
                <span>{tournament.category}</span>
                <span aria-hidden="true">·</span>
                <span>{tournament.format}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold text-[#24313D]">
                {tournament.name}
              </h1>
              <p className="text-sm text-[#667085] leading-relaxed">{tournament.description}</p>
            </div>
            <StatusBadge status={tournament.status} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-[#EDF2F7] text-sm">
            <div className="flex items-start gap-2.5">
              <Calendar className="w-4 h-4 text-[#486581] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-[#7B8794]">Schedule</p>
                <p className="font-medium text-[#24313D] tabular-nums">
                  {tournament.startDate} – {tournament.endDate}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-[#486581] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-[#7B8794]">Venue</p>
                <p className="font-medium text-[#24313D]">{tournament.venue}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Users className="w-4 h-4 text-[#486581] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-[#7B8794]">Teams Registered</p>
                <p className="font-medium text-[#24313D] tabular-nums">
                  {tournament.registeredTeamsCount} / {tournament.maxTeams} squads
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Trophy className="w-4 h-4 text-[#486581] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-[#7B8794]">Recognition</p>
                <p className="font-medium text-[#24313D] text-xs leading-snug">
                  {championTeam ? `Champion: ${championTeam.name}` : tournament.prizeNote}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to={`/tournaments/${tournament.id}/bracket`}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43] transition-colors"
            >
              <GitBranch className="w-4 h-4" /> View Bracket
            </Link>
            <Link
              to="/predictions"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#EDF2F7] text-[#243B53] border border-[#CBD5E1] rounded-md hover:bg-[#E2E8F0] transition-colors"
            >
              <Target className="w-4 h-4" /> Make Predictions
            </Link>
            <Link
              to="/teams"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#24313D] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#F7F9FC] transition-colors"
            >
              <Users className="w-4 h-4" /> Register Team
            </Link>
          </div>
        </div>
      </div>

      {/* Rules + Schedule Guard notice */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-3.5">
          <h2 className="text-lg font-semibold text-[#24313D]">Tournament Rules</h2>
          <ul className="space-y-2.5 text-sm text-[#24313D]">
            {tournament.rules.map((rule, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#3B8068] shrink-0 mt-0.5" />
                <span>{rule}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-[#F0F4F8] border border-[#CBD5E1] rounded-lg p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#243B53] font-semibold text-sm">
            <ShieldCheck className="w-4 h-4" /> Schedule &amp; Bracket Details
          </div>
          <p className="text-xs text-[#486581] leading-relaxed">
            Server-side Schedule Guard validates overlapping team slots and venues before saving
            fixtures.
          </p>
          <div className="space-y-1.5 text-xs text-[#24313D] pt-2 border-t border-[#CBD5E1]">
            <p>
              <strong>Slot Duration:</strong> {tournament.matchDurationMinutes ?? 60} min (+
              {tournament.breakMinutes ?? 15} min break)
            </p>
            {(tournament.registrationStartDate || tournament.registrationEndDate) && (
              <p>
                <strong>Registration Window:</strong>{' '}
                {tournament.registrationStartDate || 'Open'} –{' '}
                {tournament.registrationEndDate || 'TBD'}
              </p>
            )}
            {tournament.byes && tournament.byes.length > 0 && (
              <p>
                <strong>First-Round Byes:</strong> {tournament.byes.length} team(s) advanced
                directly
              </p>
            )}
            <p className="text-[#667085]">Organiser: {tournament.organiserName}</p>
          </div>
        </div>
      </div>

      {/* Matches */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-[#24313D]">
          Fixtures &amp; Results ({tournamentMatches.length})
        </h2>
        {tournamentMatches.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {tournamentMatches.map((m) => (
              <MatchCard key={m.id} match={m} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="Fixtures not published yet"
            description="Once team registrations are approved, brackets and match times will appear here."
          />
        )}
      </section>

      {/* Registered teams table */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-[#24313D]">
          Registered Teams ({tournamentTeams.length})
        </h2>
        {tournamentTeams.length > 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F7F9FC] text-xs font-medium text-[#667085] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="px-4 py-3">Team</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Captain</th>
                    <th className="px-4 py-3 text-right">W–L–D</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2F7]">
                  {tournamentTeams.map((tm) => (
                    <tr key={tm.id} className="hover:bg-[#F7F9FC] transition-colors">
                      <td className="px-4 py-3 font-medium text-[#24313D]">
                        {tm.name}{' '}
                        <span className="ml-1 font-mono text-[11px] font-normal text-[#7B8794]">
                          {tm.shortName}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#667085]">{tm.department}</td>
                      <td className="px-4 py-3 text-[#24313D]">
                        {tm.captainName}{' '}
                        <span className="block text-[11px] font-mono text-[#7B8794]">
                          {tm.captainRollNo}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#24313D]">
                        {tm.wins}–{tm.losses}–{tm.draws}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={tm.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <EmptyState
            title="No teams registered yet"
            description="Be the first department squad to register for this tournament."
          />
        )}
      </section>
    </div>
  );
};
