import React, { useEffect, useMemo, useState } from 'react';
import { Database, Medal, Trophy } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { HALL_OF_FAME_CHAMPIONS, HISTORIC_RECORDS } from '../data/mockData';
import { graphqlApi, type GraphQLHallOfFameResult } from '../services/api';
import { EmptyState } from '../components/EmptyState';
import type { Sport } from '../types';

const SPORTS: Array<'All' | Sport> = [
  'All',
  'Cricket',
  'Football',
  'Valorant',
  'BGMI',
  'Badminton',
  'Table Tennis',
];

export const HallOfFamePage: React.FC = () => {
  const { dbConnected, lastLiveUpdate } = useApp();
  const [sportFilter, setSportFilter] = useState<'All' | Sport>('All');
  const [gqlData, setGqlData] = useState<GraphQLHallOfFameResult['hallOfFame'] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!dbConnected) return;
    let active = true;
    setError(null);
    graphqlApi
      .hallOfFame(sportFilter, 24)
      .then((res) => {
        if (active) setGqlData(res.hallOfFame);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to fetch Hall of Fame via GraphQL.');
        }
      });
    return () => {
      active = false;
    };
  }, [dbConnected, sportFilter, lastLiveUpdate]);

  const fallbackChampions = useMemo(
    () =>
      HALL_OF_FAME_CHAMPIONS.filter((c) => sportFilter === 'All' || c.sport === sportFilter).map(
        (c) => ({
          id: c.id,
          year: c.year,
          tournamentName: c.tournamentName,
          sport: c.sport,
          format: 'Knockout',
          championTeam: c.championTeam,
          runnerUpTeam: c.runnerUpTeam,
          captain: c.captain,
          department: c.department,
          finalScore: c.finalScore,
          completedAt: '',
        })
      ),
    [sportFilter]
  );

  const champions = dbConnected ? (gqlData?.champions ?? []) : fallbackChampions;
  const records = dbConnected ? (gqlData?.records ?? []) : HISTORIC_RECORDS;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-medium text-[#486581]">ABES Campus Legacy Archive</p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#24313D]">Hall of Fame</h1>
          <p className="text-sm text-[#667085] leading-relaxed">
            {dbConnected
              ? 'Live tournament champions and campus records derived directly from completed MongoDB tournaments via Apollo GraphQL.'
              : 'Preview archive shown while MongoDB is disconnected.'}
          </p>
        </div>
        <div className="w-12 h-12 rounded-lg bg-[#EDF2F7] border border-[#CBD5E1] flex items-center justify-center shrink-0">
          <Trophy className="w-6 h-6 text-[#243B53]" />
        </div>
      </div>

      {dbConnected && (
        <div
          className={`rounded-md px-4 py-2.5 text-xs flex items-center gap-2 border ${
            error
              ? 'bg-[#FCEEEE] border-[#EBC8C8] text-[#A63232]'
              : 'bg-[#EDF5F2] border-[#BDD7CD] text-[#295E4B]'
          }`}
        >
          <Database className="w-3.5 h-3.5 shrink-0" />
          <span>
            {error
              ? `GraphQL error: ${error}`
              : 'Synced live via GraphQL hallOfFame query — zero duplicate archive tables.'}
          </span>
        </div>
      )}

      {/* Sport filter */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-[#7B8794] mr-1">Filter by sport:</span>
        {SPORTS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSportFilter(s)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
              sportFilter === s
                ? 'bg-[#243B53] text-white border-[#243B53]'
                : 'bg-white text-[#486581] border-[#E2E8F0] hover:border-[#486581]'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Past Champions Grid */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-[#24313D]">Tournament Champions</h2>
        {champions.length === 0 ? (
          <EmptyState
            title="No completed tournaments yet"
            description="Complete a tournament final from the Scorer Dashboard to crown your first live campus champion here."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {champions.map((champ) => (
              <article
                key={champ.id}
                className="bg-white border border-[#E2E8F0] rounded-lg p-5 flex flex-col justify-between gap-4 hover:border-[#CBD5E1] transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-[#667085]">
                    <span className="font-medium text-[#243B53] inline-flex items-center gap-1">
                      <Medal className="w-3.5 h-3.5 text-[#486581]" /> {champ.format} · {champ.year}
                    </span>
                    <span>{champ.sport}</span>
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#24313D]">{champ.championTeam}</h3>
                    <p className="text-xs text-[#667085] mt-0.5">{champ.tournamentName}</p>
                  </div>
                  <p className="text-xs text-[#24313D] bg-[#F7F9FC] border border-[#E2E8F0] rounded px-3 py-2 font-mono">
                    Final: {champ.finalScore} vs {champ.runnerUpTeam}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#EDF2F7] space-y-1 text-xs">
                  <p className="text-[#667085]">
                    Captain: <strong className="text-[#24313D] font-medium">{champ.captain}</strong> (
                    {champ.department})
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Historic records */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-[#24313D]">Campus Records</h2>
        {records.length === 0 ? (
          <p className="text-sm text-[#7B8794]">
            Campus records appear automatically once matches are completed and fan predictions are
            settled.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {records.map((rec) => (
              <div
                key={rec.id}
                className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-1.5"
              >
                <p className="text-xs text-[#667085]">
                  {rec.sport} · {rec.year}
                </p>
                <p className="text-2xl font-mono font-semibold text-[#243B53] tabular-nums">
                  {rec.value}
                </p>
                <div>
                  <p className="text-sm font-medium text-[#24313D]">{rec.title}</p>
                  <p className="text-xs text-[#7B8794]">
                    {rec.holder} ({rec.department})
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
