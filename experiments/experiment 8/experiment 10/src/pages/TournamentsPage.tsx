import React, { useMemo, useState } from 'react';
import { Plus, RefreshCw, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TournamentCard } from '../components/TournamentCard';
import { EmptyState } from '../components/EmptyState';
import { CardSkeletonGrid } from '../components/LoadingSkeleton';
import { CreateTournamentModal } from '../components/CreateTournamentModal';
import type { Sport, TournamentStatus } from '../types';

const SPORTS: Array<'All' | Sport> = [
  'All',
  'Cricket',
  'Football',
  'Valorant',
  'BGMI',
  'Badminton',
  'Table Tennis',
];

export const TournamentsPage: React.FC = () => {
  const { tournaments, currentRole, refreshConnectionAndData } = useApp();
  const [search, setSearch] = useState('');
  const [sportFilter, setSportFilter] = useState<'All' | Sport>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | TournamentStatus>('all');
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  const filtered = useMemo(() => {
    return tournaments.filter((t) => {
      const matchSport = sportFilter === 'All' || t.sport === sportFilter;
      const matchStatus = statusFilter === 'all' || t.status === statusFilter;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.sport.toLowerCase().includes(q) ||
        t.venue.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q);
      return matchSport && matchStatus && matchSearch;
    });
  }, [tournaments, search, sportFilter, statusFilter]);

  const handleRefresh = async () => {
    setHasError(false);
    setIsLoading(true);
    try {
      await refreshConnectionAndData();
    } catch {
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setSportFilter('All');
    setStatusFilter('all');
    setHasError(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#24313D]">Campus Tournaments</h1>
          <p className="text-sm text-[#667085] mt-1">
            Browse sports and esports events by discipline, format, and live status.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void handleRefresh()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#486581] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#F7F9FC] transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          {currentRole === 'organiser' && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> New Tournament
            </button>
          )}
        </div>
      </div>

      {/* Filters toolbar */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-4">
        <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#7B8794] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tournament, sport, code, or venue..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D] focus:outline-none focus:ring-2 focus:ring-[#243B53]/20 focus:border-[#243B53]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-md overflow-x-auto">
            {(['all', 'live', 'upcoming', 'completed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded capitalize transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-[#243B53] shadow-xs'
                    : 'text-[#667085] hover:text-[#24313D]'
                }`}
              >
                {st}
              </button>
            ))}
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

      {/* Results meta */}
      <div className="flex items-center justify-between text-xs text-[#667085]">
        <span className="tabular-nums">
          Showing <strong className="text-[#24313D]">{filtered.length}</strong> of{' '}
          {tournaments.length} tournaments
        </span>
        {(sportFilter !== 'All' || statusFilter !== 'all' || search) && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-[#243B53] font-medium hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Content states */}
      {hasError ? (
        <EmptyState
          title="Could not load tournaments"
          description="Unable to reach the backend API. Check your MongoDB connection and retry."
          actionLabel="Retry"
          onAction={() => void handleRefresh()}
        />
      ) : isLoading ? (
        <CardSkeletonGrid count={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={
            tournaments.length === 0
              ? 'No tournaments created yet'
              : 'No tournaments match your filters'
          }
          description={
            tournaments.length === 0
              ? 'Sign in as an Organiser to create your first tournament and open team registration.'
              : 'Try selecting a different sport or status, or clear your search query.'
          }
          actionLabel={tournaments.length === 0 ? 'Refresh' : 'Reset Filters'}
          onAction={tournaments.length === 0 ? () => void handleRefresh() : resetFilters}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((tournament) => (
            <TournamentCard key={tournament.id} tournament={tournament} />
          ))}
        </div>
      )}

      <CreateTournamentModal open={showCreate} onClose={() => setShowCreate(false)} />
    </div>
  );
};
