import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, RefreshCw, Save, Shield } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Sport } from '../types';

const SPORTS: Sport[] = [
  'Cricket',
  'Football',
  'Valorant',
  'BGMI',
  'Badminton',
  'Table Tennis',
];

export const ProfilePage: React.FC = () => {
  const {
    currentUser,
    currentRole,
    isSignedIn,
    predictions,
    tournaments,
    matches,
    updateProfile,
    refreshConnectionAndData,
    logout,
  } = useApp();
  const navigate = useNavigate();

  const [name, setName] = useState(currentUser.name);
  const [branch, setBranch] = useState(currentUser.branch);
  const [section, setSection] = useState(currentUser.section);
  const [semester, setSemester] = useState(currentUser.semester);
  const [favoriteSport, setFavoriteSport] = useState<Sport>(currentUser.favoriteSport);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(currentUser.name);
    setBranch(currentUser.branch);
    setSection(currentUser.section);
    setSemester(currentUser.semester);
    setFavoriteSport(currentUser.favoriteSport);
  }, [currentUser]);

  if (!isSignedIn) {
    return (
      <div className="max-w-lg mx-auto bg-white border border-[#E2E8F0] rounded-lg p-8 text-center space-y-4">
        <Shield className="w-9 h-9 text-[#486581] mx-auto" />
        <h1 className="text-xl font-semibold text-[#24313D]">Sign in required</h1>
        <p className="text-sm text-[#667085]">
          Log in with a MongoDB-backed account to view and edit your profile.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link
            to="/login"
            className="px-4 py-2 text-sm font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43]"
          >
            Sign In
          </Link>
          <Link
            to="/register"
            className="px-4 py-2 text-sm font-medium text-[#24313D] border border-[#CBD5E1] rounded-md hover:bg-[#F7F9FC]"
          >
            Register
          </Link>
        </div>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    const res = await updateProfile({ name, branch, section, semester, favoriteSport });
    setSaving(false);
    if (!res.ok) setError(res.reason || 'Could not update profile.');
  };

  const fanPicksCount = predictions.filter((p) => p.userId === currentUser.id).length;
  const inputCls =
    'w-full px-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D] focus:outline-none focus:ring-2 focus:ring-[#243B53]/20 focus:border-[#243B53]';

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="border-b border-[#E2E8F0] pb-4">
        <h1 className="text-2xl font-semibold text-[#24313D]">User Profile</h1>
        <p className="text-sm text-[#667085] mt-1">
          Changes persist via <code className="font-mono text-xs">PATCH /api/auth/me</code>. Account
          roles are enforced by the backend.
        </p>
      </div>

      <section className="bg-white border border-[#E2E8F0] rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-[#243B53] text-white text-xl font-semibold flex items-center justify-center shrink-0">
            {currentUser.avatarInitials}
          </div>
          <div>
            <h2 className="text-xl font-semibold text-[#24313D]">{currentUser.name}</h2>
            <p className="text-sm text-[#667085]">
              {currentUser.branch} · {currentUser.section}
            </p>
            <p className="text-xs font-mono text-[#7B8794] mt-0.5">
              {currentUser.rollNo} · {currentUser.email}
            </p>
          </div>
        </div>

        <div className="text-left sm:text-right space-y-1">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded bg-[#EDF2F7] text-[#243B53] border border-[#CBD5E1] capitalize">
            <Shield className="w-3.5 h-3.5" /> {currentRole}
          </span>
          {currentUser.joinedAt && (
            <p className="text-[11px] text-[#7B8794]">Joined {currentUser.joinedAt}</p>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleSave}
          className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-4"
        >
          <h3 className="text-base font-semibold text-[#24313D] border-b border-[#EDF2F7] pb-3">
            Edit Profile Details
          </h3>

          {error && (
            <div className="px-3.5 py-2.5 rounded-md bg-[#FCEEEE] border border-[#EBC8C8] text-xs font-medium text-[#A63232]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">
                Branch / Dept
              </label>
              <input
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">Section</label>
              <input
                type="text"
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">
                Semester / Title
              </label>
              <input
                type="text"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">
                Favourite Sport
              </label>
              <select
                value={favoriteSport}
                onChange={(e) => setFavoriteSport(e.target.value as Sport)}
                className={inputCls}
              >
                {SPORTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43] disabled:opacity-60"
            >
              <Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>

        <aside className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#24313D]">Account Summary</h3>
            <div className="space-y-2 text-xs text-[#667085]">
              <div className="flex justify-between">
                <span>Tournaments loaded</span>
                <span className="font-mono font-semibold text-[#24313D] tabular-nums">
                  {tournaments.length}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Fixtures tracked</span>
                <span className="font-mono font-semibold text-[#24313D] tabular-nums">
                  {matches.length}
                </span>
              </div>
              {currentRole === 'fan' && (
                <div className="flex justify-between">
                  <span>Saved predictions</span>
                  <span className="font-mono font-semibold text-[#243B53] tabular-nums">
                    {fanPicksCount}
                  </span>
                </div>
              )}
            </div>
            <Link
              to={
                currentRole === 'organiser'
                  ? '/organiser'
                  : currentRole === 'scorer'
                    ? '/scorer'
                    : '/fan'
              }
              className="block text-center mt-2 py-2 text-xs font-medium text-[#243B53] bg-[#EDF2F7] rounded-md hover:bg-[#E2E8F0]"
            >
              Go to {currentRole} dashboard
            </Link>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#24313D]">Session Actions</h3>
            <button
              type="button"
              onClick={() => void refreshConnectionAndData()}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-[#24313D] bg-[#F7F9FC] border border-[#CBD5E1] rounded-md hover:bg-[#EDF2F7]"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh Data
            </button>

            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-[#A63232] bg-[#FCEEEE] border border-[#EBC8C8] rounded-md hover:bg-[#F8DDDD]"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
