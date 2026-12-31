import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Award,
  BarChart3,
  CalendarDays,
  ChevronDown,
  ClipboardCheck,
  GitBranch,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  RefreshCw,
  Shield,
  Sparkles,
  Target,
  Trophy,
  UserCircle,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { UserRole } from '../types';

interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
}

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  const {
    currentRole,
    currentUser,
    isSignedIn,
    dbConnected,
    dbMessage,
    refreshConnectionAndData,
    logout,
    toasts,
    dismissToast,
  } = useApp();
  const location = useLocation();
  const navigate = useNavigate();

  const primaryNav: NavItem[] = [
    { label: 'Tournaments', to: '/tournaments', icon: <CalendarDays className="w-4 h-4" /> },
    { label: 'Brackets', to: '/brackets', icon: <GitBranch className="w-4 h-4" /> },
    { label: 'Scoreboard', to: '/scoreboard', icon: <Activity className="w-4 h-4" /> },
    { label: 'Predictions', to: '/predictions', icon: <Target className="w-4 h-4" /> },
    { label: 'Leaderboard', to: '/leaderboard', icon: <Trophy className="w-4 h-4" /> },
  ];

  const secondaryNav: NavItem[] = [
    { label: 'Statistics', to: '/stats', icon: <BarChart3 className="w-4 h-4" /> },
    { label: 'Hall of Fame', to: '/hall-of-fame', icon: <Award className="w-4 h-4" /> },
    { label: 'Teams', to: '/teams', icon: <Users className="w-4 h-4" /> },
  ];

  const roleNavByRole: Record<UserRole, NavItem[]> = {
    organiser: [
      { label: 'Organiser Dashboard', to: '/organiser', icon: <LayoutDashboard className="w-4 h-4" /> },
      { label: 'Scorer Console', to: '/scorer', icon: <ClipboardCheck className="w-4 h-4" /> },
    ],
    scorer: [
      { label: 'Scorer Dashboard', to: '/scorer', icon: <ClipboardCheck className="w-4 h-4" /> },
    ],
    fan: [
      { label: 'Fan Dashboard', to: '/fan', icon: <Sparkles className="w-4 h-4" /> },
    ],
  };

  useEffect(() => {
    setMoreOpen(false);
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [moreOpen]);

  const isMoreActive = [
    '/stats',
    '/hall-of-fame',
    '/teams',
    '/organiser',
    '/scorer',
    '/fan',
    '/profile',
  ].some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`));

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    setMoreOpen(false);
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FC] text-[#24313D]">
      {/* Clean single-row top navigation bar */}
      <header className="sticky top-0 z-30 h-14 bg-white border-b border-[#E2E8F0]">
        <div className="max-w-[1280px] h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Left: Mobile trigger + Brand */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 rounded-md text-[#486581] hover:bg-[#F0F4F8] transition-colors"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <Link to="/" className="flex items-center gap-2 whitespace-nowrap">
              <span className="w-7 h-7 rounded-md bg-[#243B53] text-white flex items-center justify-center shrink-0">
                <Shield className="w-3.5 h-3.5" />
              </span>
              <span className="text-base font-bold text-[#243B53] tracking-tight">
                BracketBuzz
              </span>
            </Link>
          </div>

          {/* Center: Primary navigation links (desktop) */}
          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary navigation">
            {primaryNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `px-3 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#EDF2F7] text-[#243B53]'
                      : 'text-[#667085] hover:text-[#24313D] hover:bg-[#F7F9FC]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}

            {/* Clean More dropdown */}
            <div className="relative" ref={moreRef}>
              <button
                type="button"
                onClick={() => setMoreOpen((prev) => !prev)}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                  isMoreActive || moreOpen
                    ? 'bg-[#EDF2F7] text-[#243B53]'
                    : 'text-[#667085] hover:text-[#24313D] hover:bg-[#F7F9FC]'
                }`}
              >
                More
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${moreOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {moreOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-56 bg-white border border-[#E2E8F0] rounded-lg shadow-md py-1.5 z-40"
                >
                  <div className="px-3 py-1 text-[11px] font-medium text-[#7B8794]">
                    Explore
                  </div>
                  {secondaryNav.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      role="menuitem"
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-3 py-2 text-sm transition-colors ${
                          isActive
                            ? 'bg-[#EDF2F7] text-[#243B53] font-medium'
                            : 'text-[#24313D] hover:bg-[#F7F9FC]'
                        }`
                      }
                    >
                      <span className="text-[#486581]">{item.icon}</span>
                      <span>{item.label}</span>
                    </NavLink>
                  ))}

                  <div className="my-1.5 border-t border-[#EDF2F7]" />
                  <div className="px-3 py-1 text-[11px] font-medium text-[#7B8794]">
                    {isSignedIn
                      ? `${currentRole.charAt(0).toUpperCase() + currentRole.slice(1)} Workspace`
                      : 'Workspace'}
                  </div>
                  {roleNavByRole[currentRole].map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      role="menuitem"
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-3 py-2 text-sm transition-colors ${
                          isActive
                            ? 'bg-[#EDF2F7] text-[#243B53] font-medium'
                            : 'text-[#24313D] hover:bg-[#F7F9FC]'
                        }`
                      }
                    >
                      <span className="text-[#486581]">{item.icon}</span>
                      <span>{item.label}</span>
                    </NavLink>
                  ))}

                  <div className="my-1.5 border-t border-[#EDF2F7]" />
                  <NavLink
                    to="/profile"
                    role="menuitem"
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-3 py-2 text-sm transition-colors ${
                        isActive
                          ? 'bg-[#EDF2F7] text-[#243B53] font-medium'
                          : 'text-[#24313D] hover:bg-[#F7F9FC]'
                      }`
                    }
                  >
                    <UserCircle className="w-4 h-4 text-[#486581]" />
                    <span>Profile</span>
                  </NavLink>
                  {!isSignedIn ? (
                    <NavLink
                      to="/register"
                      role="menuitem"
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-3 py-2 text-sm transition-colors ${
                          isActive
                            ? 'bg-[#EDF2F7] text-[#243B53] font-medium'
                            : 'text-[#24313D] hover:bg-[#F7F9FC]'
                        }`
                      }
                    >
                      <UserPlus className="w-4 h-4 text-[#486581]" />
                      <span>Create Account</span>
                    </NavLink>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-[#A63232] hover:bg-[#FCEEEE] transition-colors"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </nav>

          {/* Right: Auth / Profile action */}
          <div className="flex items-center gap-2.5 shrink-0">
            {isSignedIn ? (
              <>
                <Link
                  to={
                    currentRole === 'organiser'
                      ? '/organiser'
                      : currentRole === 'scorer'
                        ? '/scorer'
                        : '/fan'
                  }
                  className="hidden sm:inline-flex items-center px-3 py-1.5 text-xs font-medium text-[#243B53] bg-[#EDF2F7] hover:bg-[#E2E8F0] rounded-md transition-colors whitespace-nowrap capitalize"
                >
                  {currentRole} Console
                </Link>
                <Link
                  to="/profile"
                  className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-md hover:bg-[#F7F9FC] transition-colors"
                  title={`${currentUser.name} (${currentRole})`}
                >
                  <span className="w-7 h-7 rounded-full bg-[#243B53] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                    {currentUser.avatarInitials}
                  </span>
                  <span className="hidden xl:inline text-sm font-medium text-[#24313D] max-w-[120px] truncate">
                    {currentUser.name.split(' ')[0]}
                  </span>
                </Link>
              </>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43] transition-colors whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#24313D]/35"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full border-r border-[#E2E8F0] z-10 shadow-lg flex flex-col">
            <div className="h-14 px-4 border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
              <Link
                to="/"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2 whitespace-nowrap"
              >
                <span className="w-7 h-7 rounded-md bg-[#243B53] text-white flex items-center justify-center shrink-0">
                  <Shield className="w-3.5 h-3.5" />
                </span>
                <span className="text-base font-bold text-[#243B53]">BracketBuzz</span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-md text-[#667085] hover:bg-[#F0F4F8]"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Mobile navigation">
              <div className="space-y-0.5">
                <NavLink
                  to="/"
                  end
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium ${
                      isActive ? 'bg-[#EDF2F7] text-[#243B53]' : 'text-[#24313D] hover:bg-[#F7F9FC]'
                    }`
                  }
                >
                  <Home className="w-4 h-4 text-[#486581]" />
                  Home
                </NavLink>
                {primaryNav.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium ${
                        isActive ? 'bg-[#EDF2F7] text-[#243B53]' : 'text-[#24313D] hover:bg-[#F7F9FC]'
                      }`
                    }
                  >
                    <span className="text-[#486581]">{item.icon}</span>
                    {item.label}
                  </NavLink>
                ))}
              </div>

              <div>
                <p className="px-3 mb-1.5 text-[11px] font-medium text-[#7B8794]">More</p>
                <div className="space-y-0.5">
                  {secondaryNav.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium ${
                          isActive ? 'bg-[#EDF2F7] text-[#243B53]' : 'text-[#24313D] hover:bg-[#F7F9FC]'
                        }`
                      }
                    >
                      <span className="text-[#486581]">{item.icon}</span>
                      {item.label}
                    </NavLink>
                  ))}
                </div>
              </div>

              <div>
                <p className="px-3 mb-1.5 text-[11px] font-medium text-[#7B8794]">
                  {isSignedIn
                    ? `${currentRole.charAt(0).toUpperCase() + currentRole.slice(1)} Workspace`
                    : 'Workspace'}
                </p>
                <div className="space-y-0.5">
                  {roleNavByRole[currentRole].map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium ${
                          isActive ? 'bg-[#EDF2F7] text-[#243B53]' : 'text-[#24313D] hover:bg-[#F7F9FC]'
                        }`
                      }
                    >
                      <span className="text-[#486581]">{item.icon}</span>
                      {item.label}
                    </NavLink>
                  ))}
                </div>
              </div>

              <div>
                <p className="px-3 mb-1.5 text-[11px] font-medium text-[#7B8794]">Account</p>
                <div className="space-y-0.5">
                  <NavLink
                    to="/profile"
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium ${
                        isActive ? 'bg-[#EDF2F7] text-[#243B53]' : 'text-[#24313D] hover:bg-[#F7F9FC]'
                      }`
                    }
                  >
                    <UserCircle className="w-4 h-4 text-[#486581]" />
                    Profile
                  </NavLink>
                  {!isSignedIn ? (
                    <>
                      <NavLink
                        to="/login"
                        className="flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium text-[#24313D] hover:bg-[#F7F9FC]"
                      >
                        <LogIn className="w-4 h-4 text-[#486581]" />
                        Sign In
                      </NavLink>
                      <NavLink
                        to="/register"
                        className="flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium text-[#24313D] hover:bg-[#F7F9FC]"
                      >
                        <UserPlus className="w-4 h-4 text-[#486581]" />
                        Register
                      </NavLink>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium text-[#A63232] hover:bg-[#FCEEEE]"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign Out
                    </button>
                  )}
                </div>
              </div>
            </nav>

            {isSignedIn && (
              <div className="p-4 border-t border-[#E2E8F0] bg-[#F7F9FC] shrink-0">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-full bg-[#243B53] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                    {currentUser.avatarInitials}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#24313D] truncate">
                      {currentUser.name}
                    </p>
                    <p className="text-xs text-[#667085] capitalize truncate">
                      {currentRole} · {currentUser.section}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Main content container */}
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {dbConnected === false && (
          <div
            role="alert"
            className="bg-[#FCEEEE] border border-[#EBC8C8] rounded-lg px-4 py-3 text-xs text-[#7F2424] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#A63232]" />
              <div>
                <p className="font-semibold">
                  Database disconnected — showing read-only preview
                </p>
                <p className="mt-0.5 text-[#A63232]">
                  {dbMessage} Writes (sign in, register, create tournament, team registration,
                  scoring, predictions) require an active MongoDB connection.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void refreshConnectionAndData()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#EBC8C8] rounded-md font-medium text-[#7F2424] hover:bg-[#FCEEEE] whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        )}

        {children}
      </main>

      {/* Clean minimal footer */}
      <footer className="border-t border-[#E2E8F0] bg-white px-4 sm:px-6 py-5 mt-auto">
        <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#667085]">
          <p>
            <strong className="text-[#243B53] font-semibold">BracketBuzz</strong> · ABES Engineering
            College · Live Tournament Brackets &amp; Prediction League
          </p>
          <p className="text-[#7B8794]">
            {dbConnected === true
              ? 'MongoDB connected · Friendly campus competition, no real-money betting.'
              : 'Configure MONGODB_URI in backend/.env for persistent storage.'}
          </p>
        </div>
      </footer>

      {/* Toast stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]">
          {toasts.map((toast) => {
            const borderTone =
              toast.variant === 'success'
                ? 'border-[#BDD7CD] bg-white'
                : toast.variant === 'warning'
                  ? 'border-[#EBD59E] bg-white'
                  : toast.variant === 'error'
                    ? 'border-[#EBC8C8] bg-white'
                    : 'border-[#CBD5E1] bg-white';
            return (
              <div
                key={toast.id}
                className={`border ${borderTone} rounded-lg shadow-md p-3.5 flex items-start justify-between gap-3`}
                role="status"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#24313D]">{toast.title}</p>
                  {toast.description && (
                    <p className="text-xs text-[#667085] mt-0.5">{toast.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  className="text-[#7B8794] hover:text-[#24313D] p-0.5"
                  aria-label="Dismiss notification"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
