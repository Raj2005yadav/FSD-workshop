import React, { useMemo } from 'react';
import { ArrowRight, Check, Trophy } from 'lucide-react';
import type { ByeAssignment, Match } from '../types';
import { StatusBadge } from './StatusBadge';

interface BracketTreeProps {
  matches: Match[];
  byes?: ByeAssignment[];
  selectedMatchId: string | null;
  onSelectMatch: (match: Match) => void;
}

interface BracketNodeProps {
  match: Match;
  selected: boolean;
  onClick: () => void;
  isFinal?: boolean;
}

const BracketNode: React.FC<BracketNodeProps> = ({
  match,
  selected,
  onClick,
  isFinal = false,
}) => {
  const winA = match.winnerTeamId && match.winnerTeamId === match.teamA.teamId;
  const winB = match.winnerTeamId && match.winnerTeamId === match.teamB.teamId;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left bg-white rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#243B53] ${
        selected
          ? 'border-[#243B53] ring-1 ring-[#243B53]/20'
          : isFinal
            ? 'border-[#9FB3C8] hover:border-[#243B53]'
            : 'border-[#E2E8F0] hover:border-[#94A3B8]'
      }`}
    >
      <div className="px-3 py-2 border-b border-[#EDF2F7] flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono font-medium text-[#667085] flex items-center gap-1">
          {isFinal && <Trophy className="w-3 h-3 text-[#486581]" />}
          {match.code}
        </span>
        <StatusBadge status={match.status} className="text-[10px] px-1.5 py-0" />
      </div>

      <div className="divide-y divide-[#EDF2F7]">
        <div
          className={`px-3 py-2.5 flex items-center justify-between gap-2 ${
            winA ? 'bg-[#EDF5F2]' : ''
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {winA && <Check className="w-3.5 h-3.5 text-[#3B8068] shrink-0" />}
            <span
              className={`text-sm truncate ${
                winA
                  ? 'font-semibold text-[#24313D]'
                  : match.teamA.teamId
                    ? 'font-medium text-[#24313D]'
                    : 'text-[#7B8794] italic'
              }`}
            >
              {match.teamA.name}
            </span>
          </div>
          <span
            className={`font-mono text-sm tabular-nums font-semibold shrink-0 ${
              winA ? 'text-[#295E4B]' : 'text-[#667085]'
            }`}
          >
            {match.status === 'walkover'
              ? match.teamA.subScore || '—'
              : match.status === 'upcoming' && match.teamA.score === 0
                ? '—'
                : match.teamA.score}
          </span>
        </div>

        <div
          className={`px-3 py-2.5 flex items-center justify-between gap-2 ${
            winB ? 'bg-[#EDF5F2]' : ''
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {winB && <Check className="w-3.5 h-3.5 text-[#3B8068] shrink-0" />}
            <span
              className={`text-sm truncate ${
                winB
                  ? 'font-semibold text-[#24313D]'
                  : match.teamB.teamId
                    ? 'font-medium text-[#24313D]'
                    : 'text-[#7B8794] italic'
              }`}
            >
              {match.teamB.name}
            </span>
          </div>
          <span
            className={`font-mono text-sm tabular-nums font-semibold shrink-0 ${
              winB ? 'text-[#295E4B]' : 'text-[#667085]'
            }`}
          >
            {match.status === 'walkover'
              ? match.teamB.subScore || '—'
              : match.status === 'upcoming' && match.teamB.score === 0
                ? '—'
                : match.teamB.score}
          </span>
        </div>
      </div>

      <div className="px-3 py-1.5 bg-[#F7F9FC] rounded-b-lg text-[11px] text-[#7B8794] truncate tabular-nums">
        {match.scheduledDate} · {match.scheduledTime}
      </div>
    </button>
  );
};

const ROUND_ORDER_FALLBACK: Record<string, number> = {
  'Round of 32': 1,
  'Round of 16': 2,
  Quarterfinal: 3,
  Semifinal: 4,
  Final: 5,
};

export const BracketTree: React.FC<BracketTreeProps> = ({
  matches,
  byes = [],
  selectedMatchId,
  onSelectMatch,
}) => {
  const roundColumns = useMemo(() => {
    const groups = new Map<string, { round: string; order: number; items: Match[] }>();
    for (const m of matches) {
      const order = m.roundNumber ?? ROUND_ORDER_FALLBACK[m.round] ?? 1;
      const key = `${order}::${m.round}`;
      if (!groups.has(key)) {
        groups.set(key, { round: m.round, order, items: [] });
      }
      groups.get(key)!.items.push(m);
    }
    return Array.from(groups.values())
      .sort((a, b) => a.order - b.order)
      .map((col) => ({
        ...col,
        items: col.items.sort((a, b) => a.bracketSlot - b.bracketSlot),
      }));
  }, [matches]);

  const finalMatch = matches.find((m) => m.round === 'Final');
  const championName =
    finalMatch?.winnerTeamId && finalMatch.winnerTeamId === finalMatch.teamA.teamId
      ? finalMatch.teamA.name
      : finalMatch?.winnerTeamId && finalMatch.winnerTeamId === finalMatch.teamB.teamId
        ? finalMatch.teamB.name
        : null;

  return (
    <div className="space-y-5">
      {/* Explicit Bye Assignments (no fake played bye matches created) */}
      {byes.length > 0 && (
        <div className="bg-[#F0F4F8] border border-[#CBD5E1] rounded-lg px-4 py-3 text-xs text-[#24313D]">
          <p className="font-semibold mb-1.5 text-[#243B53]">
            First-Round Byes ({byes.length}) — advanced directly without fake played matches
          </p>
          <div className="flex flex-wrap gap-2">
            {byes.map((b) => (
              <span
                key={`${b.teamId}-${b.targetMatchCode}`}
                className="inline-flex items-center gap-1.5 bg-white border border-[#CBD5E1] px-2.5 py-1 rounded text-[11px] font-medium text-[#24313D]"
              >
                <span className="font-mono text-[#486581]">#{b.seed}</span>
                <span>{b.name}</span>
                <ArrowRight className="w-3 h-3 text-[#667085]" />
                <span className="font-mono text-[#243B53]">{b.targetMatchCode}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Dynamic Multi-Round Knockout Grid */}
      <div className="overflow-x-auto bracket-scroll pb-4 -mx-1 px-1">
        <div className="flex items-stretch gap-6 py-2 min-w-max">
          {roundColumns.map((col, idx) => {
            const isFinalCol = col.round === 'Final' || idx === roundColumns.length - 1;
            return (
              <React.Fragment key={`${col.order}-${col.round}`}>
                <div className="w-[248px] shrink-0 flex flex-col">
                  <div className="mb-4 pb-2 border-b border-[#E2E8F0] flex items-center justify-between">
                    <h3
                      className={`text-xs font-semibold tracking-wide ${
                        isFinalCol ? 'text-[#243B53]' : 'text-[#486581]'
                      }`}
                    >
                      {col.round === 'Final' ? 'Grand Final' : col.round}
                    </h3>
                    <span className="text-[11px] text-[#7B8794] tabular-nums">
                      {col.items.length} {col.items.length === 1 ? 'match' : 'matches'}
                    </span>
                  </div>

                  <div className="flex-1 flex flex-col justify-around gap-5">
                    {col.items.map((m) => (
                      <BracketNode
                        key={m.id}
                        match={m}
                        selected={selectedMatchId === m.id}
                        onClick={() => onSelectMatch(m)}
                        isFinal={col.round === 'Final'}
                      />
                    ))}

                    {col.round === 'Final' && (
                      <div className="bg-white rounded-lg p-4 border border-[#243B53]/30 flex items-center gap-3">
                        <div className="w-9 h-9 rounded-md bg-[#EDF2F7] flex items-center justify-center shrink-0">
                          <Trophy className="w-4 h-4 text-[#243B53]" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-[#667085]">
                            Tournament Champion
                          </p>
                          <p className="text-sm font-semibold text-[#243B53] truncate">
                            {championName ?? 'To Be Crowned'}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {idx < roundColumns.length - 1 && (
                  <div className="w-5 flex items-center justify-center pt-9 shrink-0">
                    <ArrowRight className="w-4 h-4 text-[#94A3B8]" aria-hidden="true" />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
};
