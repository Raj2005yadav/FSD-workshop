import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, LogIn, Plus, Search, Trash2, Users, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';

const DEPARTMENTS = [
  'CSE – Data Science',
  'Computer Science',
  'Information Technology',
  'CSE – AI & ML',
  'ECE',
  'Mechanical Engineering',
  'Electrical & Electronics',
  'MCA',
];

export const TeamsPage: React.FC = () => {
  const {
    teams,
    tournaments,
    currentRole,
    isSignedIn,
    registerTeam,
    updateTeamStatus,
    withdrawTeamWithWalkover,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'manage' | 'register'>('manage');
  const [search, setSearch] = useState('');
  const [tournamentFilter, setTournamentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Registration form state
  const [teamName, setTeamName] = useState('');
  const [shortName, setShortName] = useState('');
  const [tournamentId, setTournamentId] = useState(tournaments[0]?.id ?? '');
  const [department, setDepartment] = useState(DEPARTMENTS[0]);
  const [captainName, setCaptainName] = useState('');
  const [captainRollNo, setCaptainRollNo] = useState('');
  const [players, setPlayers] = useState([
    { name: '', rollNo: '', position: 'All-rounder' },
    { name: '', rollNo: '', position: 'Player' },
  ]);
  const [formError, setFormError] = useState('');

  const effectiveTournamentId = tournamentId || tournaments[0]?.id || '';

  const tournamentMap = useMemo(
    () => new Map(tournaments.map((t) => [t.id, t.name])),
    [tournaments]
  );

  const filteredTeams = useMemo(() => {
    return teams.filter((tm) => {
      const mTour = tournamentFilter === 'all' || tm.tournamentId === tournamentFilter;
      const mStatus = statusFilter === 'all' || tm.status === statusFilter;
      const q = search.trim().toLowerCase();
      const mSearch =
        !q ||
        tm.name.toLowerCase().includes(q) ||
        tm.captainName.toLowerCase().includes(q) ||
        tm.department.toLowerCase().includes(q);
      return mTour && mStatus && mSearch;
    });
  }, [teams, tournamentFilter, statusFilter, search]);

  const handlePlayerChange = (
    idx: number,
    field: 'name' | 'rollNo' | 'position',
    value: string
  ) => {
    setPlayers((prev) => prev.map((p, i) => (i === idx ? { ...p, [field]: value } : p)));
  };

  const addPlayerRow = () => {
    setPlayers((prev) => [...prev, { name: '', rollNo: '', position: 'Player' }]);
  };

  const removePlayerRow = (idx: number) => {
    setPlayers((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveTournamentId) {
      setFormError('Please select a tournament before registering a team.');
      return;
    }
    if (teamName.trim().length < 2) {
      setFormError('Please enter a valid team name (at least 2 characters).');
      return;
    }
    if (!captainName.trim() || !captainRollNo.trim()) {
      setFormError('Captain name and roll number are required.');
      return;
    }

    const filledPlayers = players.filter((p) => p.name.trim() || p.rollNo.trim());
    const validPlayers =
      filledPlayers.length > 0
        ? filledPlayers.map((p) => ({
            name: p.name.trim(),
            rollNo: p.rollNo.trim().toUpperCase(),
            position: p.position.trim() || 'Player',
          }))
        : [
            {
              name: captainName.trim(),
              rollNo: captainRollNo.trim().toUpperCase(),
              position: 'Captain',
            },
          ];

    const seenRolls = new Set<string>();
    for (let i = 0; i < validPlayers.length; i++) {
      const pl = validPlayers[i];
      if (!pl.name || !pl.rollNo) {
        setFormError(`Player #${i + 1} must include both name and roll number.`);
        return;
      }
      if (seenRolls.has(pl.rollNo)) {
        setFormError(`Duplicate player roll number "${pl.rollNo}" detected in roster.`);
        return;
      }
      seenRolls.add(pl.rollNo);
    }

    setFormError('');
    const result = await registerTeam({
      name: teamName.trim(),
      shortName: shortName.trim(),
      tournamentId: effectiveTournamentId,
      department,
      captainName: captainName.trim(),
      captainRollNo: captainRollNo.trim().toUpperCase(),
      players: validPlayers,
    });

    if (!result.ok) {
      setFormError(result.reason || 'Team registration failed.');
      return;
    }

    setTeamName('');
    setShortName('');
    setCaptainName('');
    setCaptainRollNo('');
    setPlayers([
      { name: '', rollNo: '', position: 'All-rounder' },
      { name: '', rollNo: '', position: 'Player' },
    ]);
    setActiveTab('manage');
  };

  const inputCls =
    'w-full px-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D] focus:outline-none focus:ring-2 focus:ring-[#243B53]/20 focus:border-[#243B53]';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#24313D]">
            Team Registration &amp; Management
          </h1>
          <p className="text-sm text-[#667085] mt-1">
            Register branch squads with player rosters, review approvals, or withdraw teams with
            automatic walkover handling.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-md shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('manage')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              activeTab === 'manage'
                ? 'bg-white text-[#243B53] shadow-xs'
                : 'text-[#667085] hover:text-[#24313D]'
            }`}
          >
            Manage Teams ({teams.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('register')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              activeTab === 'register'
                ? 'bg-white text-[#243B53] shadow-xs'
                : 'text-[#667085] hover:text-[#24313D]'
            }`}
          >
            + Register Team
          </button>
        </div>
      </div>

      {activeTab === 'manage' ? (
        <div className="space-y-5">
          {/* Search & filters */}
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#7B8794] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search team name, captain, or department..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D] focus:outline-none focus:ring-2 focus:ring-[#243B53]/20 focus:border-[#243B53]"
              />
            </div>

            <select
              aria-label="Filter by tournament"
              value={tournamentFilter}
              onChange={(e) => setTournamentFilter(e.target.value)}
              className="px-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D] focus:outline-none focus:ring-2 focus:ring-[#243B53]/20"
            >
              <option value="all">All Tournaments</option>
              {tournaments.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D] focus:outline-none focus:ring-2 focus:ring-[#243B53]/20"
            >
              <option value="all">All Statuses</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="rejected">Rejected</option>
              <option value="withdrawn">Withdrawn</option>
            </select>
          </div>

          {filteredTeams.length === 0 ? (
            <EmptyState
              title="No teams match your search"
              description="Adjust your filters or register a new department team."
              actionLabel="Register New Team"
              onAction={() => setActiveTab('register')}
              icon={<Users className="w-5 h-5" />}
            />
          ) : (
            <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F7F9FC] text-xs font-medium text-[#667085] border-b border-[#E2E8F0]">
                    <tr>
                      <th className="px-4 py-3">Team</th>
                      <th className="px-4 py-3">Tournament</th>
                      <th className="px-4 py-3">Captain</th>
                      <th className="px-4 py-3 text-right">Roster</th>
                      <th className="px-4 py-3">Status</th>
                      {currentRole === 'organiser' && (
                        <th className="px-4 py-3 text-right">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF2F7]">
                    {filteredTeams.map((tm) => (
                      <tr key={tm.id} className="hover:bg-[#F7F9FC]">
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#24313D]">
                            {tm.name}{' '}
                            <span className="font-mono text-[11px] font-normal text-[#7B8794]">
                              {tm.shortName}
                            </span>
                          </p>
                          <p className="text-xs text-[#7B8794]">{tm.department}</p>
                        </td>
                        <td className="px-4 py-3 text-[#24313D]">
                          <p className="text-xs font-medium">{tournamentMap.get(tm.tournamentId)}</p>
                          <p className="text-[11px] text-[#7B8794]">{tm.sport}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-medium text-[#24313D]">{tm.captainName}</p>
                          <p className="text-[11px] font-mono text-[#7B8794]">{tm.captainRollNo}</p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#24313D]">
                          {tm.players.length}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={tm.status} />
                        </td>
                        {currentRole === 'organiser' && (
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {tm.status === 'pending' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => updateTeamStatus(tm.id, 'approved')}
                                    className="p-1.5 rounded bg-[#EDF5F2] text-[#295E4B] hover:bg-[#D8EAE3]"
                                    title="Approve team"
                                    aria-label={`Approve ${tm.name}`}
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updateTeamStatus(tm.id, 'rejected')}
                                    className="p-1.5 rounded bg-[#FCEEEE] text-[#A63232] hover:bg-[#F8DDDD]"
                                    title="Reject team"
                                    aria-label={`Reject ${tm.name}`}
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                              {tm.status === 'approved' && (
                                <button
                                  type="button"
                                  onClick={() => withdrawTeamWithWalkover(tm.id)}
                                  className="px-2 py-1 text-[11px] font-medium text-[#4B5563] bg-[#F1F5F9] border border-[#CBD5E1] rounded hover:bg-[#E2E8F0]"
                                >
                                  Withdraw
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleRegisterSubmit}
          className="max-w-3xl bg-white border border-[#E2E8F0] rounded-lg p-6 sm:p-8 space-y-6"
        >
          <div className="border-b border-[#EDF2F7] pb-3">
            <h2 className="text-xl font-semibold text-[#24313D]">Register a Squad</h2>
            <p className="text-xs text-[#667085] mt-1">
              {currentRole === 'organiser'
                ? 'Added directly as Approved in Organiser mode.'
                : 'Submitted with Pending status until an Organiser reviews it.'}
            </p>
          </div>

          {!isSignedIn && (
            <div className="bg-[#FEF7E6] border border-[#EBD59E] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#92600A]">
              <span className="inline-flex items-center gap-2">
                <LogIn className="w-4 h-4 shrink-0" />
                Sign in before submitting so your team registration can be saved to MongoDB.
              </span>
              <Link
                to="/login"
                className="px-3 py-1.5 font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43]"
              >
                Sign In
              </Link>
            </div>
          )}

          {formError && (
            <div className="px-3.5 py-2.5 rounded-md bg-[#FCEEEE] border border-[#EBC8C8] text-xs font-medium text-[#A63232]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">Team Name</label>
              <input
                type="text"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="e.g., DataScience Wolves"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">
                3-Letter Code
              </label>
              <input
                type="text"
                maxLength={3}
                value={shortName}
                onChange={(e) => setShortName(e.target.value.toUpperCase())}
                placeholder="DSW"
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">
                Select Tournament
              </label>
              <select
                value={effectiveTournamentId}
                onChange={(e) => setTournamentId(e.target.value)}
                className={inputCls}
              >
                {tournaments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.sport})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">Department</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className={inputCls}
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">
                Captain Name
              </label>
              <input
                type="text"
                value={captainName}
                onChange={(e) => setCaptainName(e.target.value)}
                placeholder="Full name"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">
                Captain Roll No.
              </label>
              <input
                type="text"
                value={captainRollNo}
                onChange={(e) => setCaptainRollNo(e.target.value)}
                placeholder="2503215400XXX"
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>

          {/* Dynamic roster builder */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[#24313D]">
                Player Roster ({players.length})
              </label>
              <button
                type="button"
                onClick={addPlayerRow}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#243B53] hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Add Player
              </button>
            </div>
            <div className="space-y-2.5">
              {players.map((pl, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-[1.5fr_1fr_1fr_auto] gap-2 items-center"
                >
                  <input
                    type="text"
                    value={pl.name}
                    onChange={(e) => handlePlayerChange(idx, 'name', e.target.value)}
                    placeholder={`Player ${idx + 1} name`}
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={pl.rollNo}
                    onChange={(e) => handlePlayerChange(idx, 'rollNo', e.target.value)}
                    placeholder="Roll no."
                    className={`${inputCls} font-mono`}
                  />
                  <input
                    type="text"
                    value={pl.position}
                    onChange={(e) => handlePlayerChange(idx, 'position', e.target.value)}
                    placeholder="Role / position"
                    className={inputCls}
                  />
                  <button
                    type="button"
                    onClick={() => removePlayerRow(idx)}
                    disabled={players.length === 1}
                    className="p-2 text-[#7B8794] hover:text-[#A63232] disabled:opacity-40"
                    aria-label="Remove player"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[#EDF2F7] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('manage')}
              className="px-4 py-2 text-sm font-medium text-[#486581] border border-[#CBD5E1] rounded-md hover:bg-[#F7F9FC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43]"
            >
              Submit Team Registration
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
