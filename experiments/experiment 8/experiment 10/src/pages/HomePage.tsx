import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, GitBranch, Target, Trophy } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { StatCard } from '../components/StatCard';
import { MatchCard } from '../components/MatchCard';
import { TournamentCard } from '../components/TournamentCard';
import { EmptyState } from '../components/EmptyState';

export const HomePage: React.FC = () => {
  const { tournaments, matches, teams, leaderboard } = useApp();
  const navigate = useNavigate();

  const liveMatches = matches.filter((m) => m.status === 'live');
  const upcomingMatches = matches.filter((m) => m.status === 'upcoming').slice(0, 3);
  const featured = tournaments.filter((t) => t.featured);
  const featuredTournaments = (featured.length > 0 ? featured : tournaments).slice(0, 3);
  const topPredictor = [...leaderboard].sort((a, b) => b.points - a.points)[0];

  const tournamentNameMap = new Map(tournaments.map((t) => [t.id, t.name]));

  return (
    <div className="space-y-8">
      {/* Clean light introduction section */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-6 sm:p-8">
        <div className="max-w-2xl space-y-3.5">
          <p className="text-xs font-medium text-[#486581]">
            ABES Engineering College · Campus Sports &amp; Esports
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#24313D] tracking-tight leading-snug text-balance">
            Live Tournament Brackets &amp; Prediction League
          </h1>
          <p className="text-sm text-[#667085] leading-relaxed">
            Organise campus cricket, football, badminton, and esports events in one place. Track
            interactive knockout brackets, follow live match scores, and compete on the fan
            prediction leaderboard with zero real-money betting.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/brackets"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43] transition-colors whitespace-nowrap"
            >
              <GitBranch className="w-4 h-4" /> Explore Brackets
            </Link>
            <Link
              to="/scoreboard"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-white text-[#24313D] border border-[#CBD5E1] rounded-md hover:bg-[#F7F9FC] transition-colors whitespace-nowrap"
            >
              Live Scoreboard
            </Link>
            <Link
              to="/predictions"
              className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-medium text-[#243B53] hover:text-[#1C2F43] underline underline-offset-4 whitespace-nowrap"
            >
              Predict Winners
            </Link>
          </div>
        </div>
      </section>

      {/* Quick statistics strip */}
      <section aria-label="Quick campus statistics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Active Tournaments"
          value={tournaments.filter((t) => t.status !== 'completed').length}
          helper={`${tournaments.filter((t) => t.status === 'live').length} live right now`}
          accent="navy"
        />
        <StatCard
          label="Registered Squads"
          value={teams.length}
          helper={`${teams.filter((t) => t.status === 'pending').length} pending approval`}
          accent="slate"
        />
        <StatCard
          label="Live Matches"
          value={liveMatches.length}
          helper={`${matches.filter((m) => m.status === 'upcoming').length} upcoming fixtures`}
        />
        <StatCard
          label="Top Fan Predictor"
          value={topPredictor ? `${topPredictor.points} pts` : '0 pts'}
          helper={topPredictor ? topPredictor.name : 'No picks yet'}
          accent="green"
        />
      </section>

      {/* Live matches */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4 border-b border-[#E2E8F0] pb-2.5">
          <div>
            <h2 className="text-lg font-semibold text-[#24313D]">Live Matches</h2>
            <p className="text-xs text-[#667085] mt-0.5">
              Live fixtures currently in progress across campus grounds and labs.
            </p>
          </div>
          <Link
            to="/scoreboard"
            className="inline-flex items-center gap-1 text-sm font-medium text-[#243B53] hover:text-[#1C2F43] whitespace-nowrap"
          >
            All scores <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {liveMatches.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {liveMatches.map((match) => (
              <MatchCard
                key={match.id}
                match={match}
                tournamentName={tournamentNameMap.get(match.tournamentId)}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No matches live right now"
            description="Check the upcoming schedule or open the scorer console to set a fixture live."
            actionLabel="View Schedule"
            onAction={() => navigate('/scoreboard')}
          />
        )}
      </section>

      {/* Featured tournaments */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4 border-b border-[#E2E8F0] pb-2.5">
          <div>
            <h2 className="text-lg font-semibold text-[#24313D]">Featured Tournaments</h2>
            <p className="text-xs text-[#667085] mt-0.5">
              Inter-department sports and esports championships open to follow.
            </p>
          </div>
          <Link
            to="/tournaments"
            className="inline-flex items-center gap-1 text-sm font-medium text-[#243B53] hover:text-[#1C2F43] whitespace-nowrap"
          >
            Browse all <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {featuredTournaments.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {featuredTournaments.map((t) => (
              <TournamentCard key={t.id} tournament={t} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No tournaments created yet"
            description="Sign in as an Organiser to create your first tournament and generate brackets."
            actionLabel="Browse Tournaments"
            onAction={() => navigate('/tournaments')}
          />
        )}
      </section>

      {/* Upcoming matches + 4-step campus workflow */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-4">
          <div className="flex items-end justify-between gap-4 border-b border-[#E2E8F0] pb-2.5">
            <div>
              <h2 className="text-lg font-semibold text-[#24313D]">Upcoming Matches</h2>
              <p className="text-xs text-[#667085] mt-0.5">
                Predictions lock automatically once a match starts.
              </p>
            </div>
            <Link
              to="/predictions"
              className="inline-flex items-center gap-1 text-sm font-medium text-[#243B53] hover:text-[#1C2F43] whitespace-nowrap"
            >
              Predict <Target className="w-4 h-4" />
            </Link>
          </div>
          {upcomingMatches.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {upcomingMatches.map((match) => (
                <MatchCard
                  key={match.id}
                  match={match}
                  tournamentName={tournamentNameMap.get(match.tournamentId)}
                  showVenue={false}
                  actionSlot={
                    <Link
                      to="/predictions"
                      className="inline-flex items-center gap-1 font-medium text-[#243B53] hover:text-[#1C2F43] whitespace-nowrap"
                    >
                      Pick winner <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  }
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No upcoming matches scheduled"
              description="Once an organiser generates a bracket, upcoming fixtures will appear here for predictions."
              actionLabel="Explore Brackets"
              onAction={() => navigate('/brackets')}
            />
          )}
        </div>

        <aside className="bg-white border border-[#E2E8F0] rounded-lg p-5 flex flex-col justify-between gap-5">
          <div>
            <h2 className="text-base font-semibold text-[#24313D]">How BracketBuzz Works</h2>
            <p className="text-xs text-[#667085] mt-0.5">
              End-to-end tournament flow for campus clubs and fans.
            </p>
            <ol className="mt-4 space-y-3.5">
              {[
                {
                  num: '1',
                  title: 'Create Event',
                  desc: 'Organiser chooses sport, knockout or round-robin format, dates, and venue.',
                },
                {
                  num: '2',
                  title: 'Register Teams',
                  desc: 'Captains submit branch rosters; organiser approves squads and generates brackets.',
                },
                {
                  num: '3',
                  title: 'Play Live',
                  desc: 'Scorers update live scores and winners advance automatically through each round.',
                },
                {
                  num: '4',
                  title: 'Predict & Climb',
                  desc: 'Fans pick winners before match start to earn points on the campus leaderboard.',
                },
              ].map((step) => (
                <li key={step.num} className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#EDF2F7] text-[#243B53] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    {step.num}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-[#24313D]">{step.title}</p>
                    <p className="text-xs text-[#667085] leading-relaxed">{step.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <Link
            to="/hall-of-fame"
            className="pt-3.5 border-t border-[#EDF2F7] flex items-center justify-between text-sm font-medium text-[#243B53] hover:text-[#1C2F43]"
          >
            <span className="inline-flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#486581]" /> Visit Hall of Fame
            </span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </aside>
      </section>
    </div>
  );
};
