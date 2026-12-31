import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { TournamentsPage } from './pages/TournamentsPage';
import { TournamentDetailPage } from './pages/TournamentDetailPage';
import { BracketPage } from './pages/BracketPage';
import { ScoreboardPage } from './pages/ScoreboardPage';
import { OrganiserDashboardPage } from './pages/OrganiserDashboardPage';
import { TeamsPage } from './pages/TeamsPage';
import { ScorerDashboardPage } from './pages/ScorerDashboardPage';
import { FanDashboardPage } from './pages/FanDashboardPage';
import { PredictionsPage } from './pages/PredictionsPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { StatsPage } from './pages/StatsPage';
import { HallOfFamePage } from './pages/HallOfFamePage';
import { ProfilePage } from './pages/ProfilePage';

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppShell>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/tournaments" element={<TournamentsPage />} />
            <Route path="/tournaments/:id" element={<TournamentDetailPage />} />
            <Route path="/tournaments/:id/bracket" element={<BracketPage />} />
            <Route path="/brackets" element={<BracketPage />} />
            <Route path="/scoreboard" element={<ScoreboardPage />} />
            <Route path="/organiser" element={<OrganiserDashboardPage />} />
            <Route path="/teams" element={<TeamsPage />} />
            <Route path="/scorer" element={<ScorerDashboardPage />} />
            <Route path="/fan" element={<FanDashboardPage />} />
            <Route path="/predictions" element={<PredictionsPage />} />
            <Route path="/leaderboard" element={<LeaderboardPage />} />
            <Route path="/stats" element={<StatsPage />} />
            <Route path="/hall-of-fame" element={<HallOfFamePage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </BrowserRouter>
    </AppProvider>
  );
}
