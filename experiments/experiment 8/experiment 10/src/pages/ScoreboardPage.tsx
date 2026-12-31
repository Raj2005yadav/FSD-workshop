import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, Radio, RefreshCw, Search, WifiOff } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MatchCard } from '../components/MatchCard';
import { EmptyState } from '../components/EmptyState';
import type { MatchStatus, Sport } from '../types';

const SPORTS: Array<'All' | Sport> = [
  'All',
  'Cricket',
  'Football',
  'Valorant',
  'BGMI',
  'Badminton',
  'Table Tennis',
];

export const ScoreboardPage: React.FC = () => {
  const {
    matches,
    tournaments,
    currentRole,
    socketStatus,
    viewerCount,
    lastLiveUpdate,
    refreshConnectionAndData,
  } = useApp();
  const [statusTab, setStatusTab] = useState<'all' | MatchStatus>('all');
  const [sportFilter, setSportFilter] = useState<'All' | Sport>('All');
  const [search, setSearch] = useState('');

  const tournamentNameMap = useMemo(
    () => new Map(tournaments.map((t) => [t.id, t.name])),
    [tournaments]
  );

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      const matchStatus =
        statusTab === 'all'
          ? true
          : statusTab === 'completed'
            ? m.status === 'completed' || m.status === 'walkover'
            : m.status === statusTab;
      const matchSport = sportFilter === 'All' || m.sport === sportFilter;
      const q = search.trim().toLowerCase();
      const matchQuery =
        !q ||
        m.teamA.name.toLowerCase().includes(q) ||
        m.teamB.name.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.venue.toLowerCase().includes(q);
      return matchStatus && matchSport && matchQuery;
    });
  }, [matches, statusTab, sportFilter, search]);

  const counts = useMemo(
    () => ({
      all: matches.length,
      live: matches.filter((m) => m.status === 'live').length,
      upcoming: matches.filter((m) => m.status === 'upcoming').length,
      completed: matches.filter((m) => m.status === 'completed' || m.status === 'walkover').length,
    }),
    [matches]
  );

  const clearFilters = () => {
    setStatusTab('all');
    setSportFilter('All');
    setSearch('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#24313D]">Live Scoreboard</h1>
          <p className="text-sm text-[#667085] mt-1">
            Follow live, upcoming, and completed campus fixtures across every sport and esport.
          </p>
        </div>
        {(currentRole === 'scorer' || currentRole === 'organiser') && (
          <Link
            to="/scorer"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43] whitespace-nowrap shrink-0"
          >
            <ClipboardCheck className="w-4 h-4" /> Open Scorer Console
          </Link>
        )}
      </div>

      {/* Real-time Socket.io status banner */}
      <div
        className={`rounded-md px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2.5 border ${
          socketStatus === 'connected'
            ? 'bg-[#EDF5F2] border-[#BDD7CD] text-[#295E4B]'
            : socketStatus === 'reconnecting' || socketStatus === 'connecting'
              ? 'bg-[#FEF7E6] border-[#EBD59E] text-[#92600A]'
              : 'bg-[#FCEEEE] border-[#EBC8C8] text-[#A63232]'
        }`}
      >
        <div className="flex items-center gap-2.5">
          {socketStatus === 'connected' ? (
            <Radio className="w-4 h-4 shrink-0" />
          ) : (
            <WifiOff className="w-4 h-4 shrink-0" />
          )}
          <p>
            {socketStatus === 'connected' ? (
              <>
                <strong className="font-semibold">Live sync active</strong> · Score changes and
                confirmed results update automatically
                {viewerCount > 0 ? ` · ${viewerCount} connected` : ''}.
              </>
            ) : socketStatus === 'reconnecting' || socketStatus === 'connecting' ? (
              <>
                <strong className="font-semibold">Connecting to live scoreboard…</strong> We will
                re-sync the latest confirmed database state automatically.
              </>
            ) : (
              <>
                <strong className="font-semibold">Live updates disconnected.</strong> Showing last
                synced data from the database.
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {lastLiveUpdate && (
            <span className="font-mono text-[11px] opacity-80 tabular-nums">
              Updated{' '}
              {new Date(lastLiveUpdate).toLocaleTimeString('en-IN', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
          )}
          {socketStatus !== 'connected' && (
            <button
              type="button"
              onClick={() => void refreshConnectionAndData()}
              className="inline-flex items-center gap-1 font-medium underline hover:opacity-80"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Sync Now
            </button>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-md overflow-x-auto">
            {(
              [
                { id: 'all', label: `All (${counts.all})` },
                { id: 'live', label: `Live (${counts.live})` },
                { id: 'upcoming', label: `Upcoming (${counts.upcoming})` },
                { id: 'completed', label: `Completed (${counts.completed})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap tabular-nums ${
                  statusTab === tab.id
                    ? 'bg-white text-[#243B53] shadow-xs'
                    : 'text-[#667085] hover:text-[#24313D]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#7B8794] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search team, match code, venue..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D] focus:outline-none focus:ring-2 focus:ring-[#243B53]/20 focus:border-[#243B53]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#7B8794] mr-1">Sport:</span>
          {SPORTS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSportFilter(s)}
              className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                sportFilter === s
                  ? 'bg-[#243B53] text-white border-[#243B53]'
                  : 'bg-[#F7F9FC] text-[#486581] border-[#E2E8F0] hover:border-[#486581]'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Matches grid */}
      {filteredMatches.length === 0 ? (
        <EmptyState
          title="No matches found"
          description="Try clearing your search or switching to another status tab."
          actionLabel="Show All Matches"
          onAction={clearFilters}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredMatches.map((match) => (
            <MatchCard
              key={match.id}
              match={match}
              tournamentName={tournamentNameMap.get(match.tournamentId)}
            />
          ))}
        </div>
      )}
    </div>
  );
};
