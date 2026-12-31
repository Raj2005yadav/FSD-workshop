import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, MapPin, Users } from 'lucide-react';
import type { Tournament } from '../types';
import { StatusBadge } from './StatusBadge';

interface TournamentCardProps {
  tournament: Tournament;
}

export const TournamentCard: React.FC<TournamentCardProps> = ({ tournament }) => {
  const fillPct = Math.min(
    100,
    Math.round((tournament.registeredTeamsCount / Math.max(1, tournament.maxTeams)) * 100)
  );

  return (
    <article className="bg-white border border-[#E2E8F0] rounded-lg p-5 flex flex-col justify-between gap-4 hover:border-[#CBD5E1] transition-colors">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs text-[#667085]">
            <span className="font-medium text-[#243B53]">{tournament.sport}</span>
            <span aria-hidden="true">·</span>
            <span>{tournament.category}</span>
            <span aria-hidden="true">·</span>
            <span>{tournament.format}</span>
          </div>
          <StatusBadge status={tournament.status} />
        </div>

        <div>
          <h3 className="text-base font-semibold text-[#24313D] leading-snug">
            <Link
              to={`/tournaments/${tournament.id}`}
              className="hover:text-[#243B53] transition-colors"
            >
              {tournament.name}
            </Link>
          </h3>
          <p className="text-sm text-[#667085] mt-1.5 line-clamp-2">{tournament.description}</p>
        </div>
      </div>

      <div className="space-y-3">
        <div className="space-y-1.5 text-xs text-[#667085]">
          <div className="flex items-center gap-2 tabular-nums">
            <Calendar className="w-3.5 h-3.5 text-[#486581] shrink-0" />
            <span>
              {tournament.startDate} to {tournament.endDate}
            </span>
          </div>
          <div className="flex items-center gap-2 truncate">
            <MapPin className="w-3.5 h-3.5 text-[#486581] shrink-0" />
            <span className="truncate">{tournament.venue}</span>
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Users className="w-3.5 h-3.5 text-[#486581] shrink-0" />
              {tournament.registeredTeamsCount} / {tournament.maxTeams} teams
            </span>
            <span className="font-mono text-[11px] text-[#7B8794]">{tournament.code}</span>
          </div>
          <div className="h-1.5 bg-[#EDF2F7] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#243B53] rounded-full transition-all duration-300"
              style={{ width: `${fillPct}%` }}
            />
          </div>
        </div>

        <div className="pt-3 border-t border-[#EDF2F7] flex items-center justify-between gap-2 text-sm">
          <Link
            to={`/tournaments/${tournament.id}`}
            className="font-medium text-[#24313D] hover:text-[#243B53] transition-colors whitespace-nowrap"
          >
            View details
          </Link>
          <Link
            to={`/tournaments/${tournament.id}/bracket`}
            className="inline-flex items-center gap-1 font-medium text-[#243B53] hover:text-[#1C2F43] whitespace-nowrap"
          >
            Open bracket <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
};
