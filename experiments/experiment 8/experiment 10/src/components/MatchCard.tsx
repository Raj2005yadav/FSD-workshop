import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, MapPin } from 'lucide-react';
import type { Match } from '../types';
import { StatusBadge } from './StatusBadge';

interface MatchCardProps {
  match: Match;
  tournamentName?: string;
  actionSlot?: React.ReactNode;
  showVenue?: boolean;
}

export const MatchCard: React.FC<MatchCardProps> = ({
  match,
  tournamentName,
  actionSlot,
  showVenue = true,
}) => {
  const isTeamAWinner = match.winnerTeamId && match.winnerTeamId === match.teamA.teamId;
  const isTeamBWinner = match.winnerTeamId && match.winnerTeamId === match.teamB.teamId;

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-[#CBD5E1] transition-colors">
      {/* Header metadata */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#667085]">
            <span className="font-mono font-medium text-[#243B53]">{match.code}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{match.sport}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{match.round}</span>
          </div>
          {tournamentName && (
            <p className="text-xs text-[#7B8794] truncate mt-0.5">{tournamentName}</p>
          )}
        </div>
        <StatusBadge status={match.status} />
      </div>

      {/* Teams & Scores */}
      <div className="space-y-2">
        <div
          className={`flex items-center justify-between gap-3 py-2 px-2.5 rounded-md border ${
            isTeamAWinner
              ? 'bg-[#EDF5F2] border-[#BDD7CD]'
              : 'bg-[#F7F9FC] border-transparent'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-7 rounded bg-white border border-[#E2E8F0] text-[#243B53] text-[11px] font-mono font-semibold flex items-center justify-center shrink-0">
              {match.teamA.shortName}
            </span>
            <div className="min-w-0">
              <p
                className={`text-sm truncate ${
                  isTeamAWinner ? 'font-semibold text-[#24313D]' : 'font-medium text-[#24313D]'
                }`}
              >
                {match.teamA.name}
                {isTeamAWinner && (
                  <span className="ml-1.5 text-[11px] font-medium text-[#295E4B]">Winner</span>
                )}
              </p>
              {match.teamA.subScore && (
                <p className="text-[11px] font-mono text-[#7B8794]">{match.teamA.subScore}</p>
              )}
            </div>
          </div>
          <span
            className={`text-base font-mono tabular-nums font-semibold shrink-0 ${
              isTeamAWinner ? 'text-[#295E4B]' : 'text-[#24313D]'
            }`}
          >
            {match.status === 'upcoming' && match.teamA.score === 0 ? '—' : match.teamA.score}
          </span>
        </div>

        <div
          className={`flex items-center justify-between gap-3 py-2 px-2.5 rounded-md border ${
            isTeamBWinner
              ? 'bg-[#EDF5F2] border-[#BDD7CD]'
              : 'bg-[#F7F9FC] border-transparent'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-7 rounded bg-white border border-[#E2E8F0] text-[#243B53] text-[11px] font-mono font-semibold flex items-center justify-center shrink-0">
              {match.teamB.shortName}
            </span>
            <div className="min-w-0">
              <p
                className={`text-sm truncate ${
                  isTeamBWinner ? 'font-semibold text-[#24313D]' : 'font-medium text-[#24313D]'
                }`}
              >
                {match.teamB.name}
                {isTeamBWinner && (
                  <span className="ml-1.5 text-[11px] font-medium text-[#295E4B]">Winner</span>
                )}
              </p>
              {match.teamB.subScore && (
                <p className="text-[11px] font-mono text-[#7B8794]">{match.teamB.subScore}</p>
              )}
            </div>
          </div>
          <span
            className={`text-base font-mono tabular-nums font-semibold shrink-0 ${
              isTeamBWinner ? 'text-[#295E4B]' : 'text-[#24313D]'
            }`}
          >
            {match.status === 'upcoming' && match.teamB.score === 0 ? '—' : match.teamB.score}
          </span>
        </div>
      </div>

      {/* Footer note & actions */}
      <div className="pt-3 border-t border-[#EDF2F7] flex flex-wrap items-center justify-between gap-2 text-xs text-[#667085]">
        <div className="min-w-0 space-y-0.5">
          <div className="font-medium text-[#24313D] tabular-nums">
            {match.scheduledDate} · {match.scheduledTime}
            {match.periodLabel ? ` · ${match.periodLabel}` : ''}
          </div>
          {showVenue && (
            <div className="flex items-center gap-1 text-[#7B8794] truncate">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{match.venue}</span>
            </div>
          )}
        </div>

        {actionSlot ? (
          actionSlot
        ) : (
          <Link
            to={`/tournaments/${match.tournamentId}/bracket`}
            className="inline-flex items-center gap-1 font-medium text-[#243B53] hover:text-[#1C2F43] whitespace-nowrap shrink-0"
          >
            Bracket <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>
    </div>
  );
};
