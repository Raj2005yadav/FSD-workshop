import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Info } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Sport } from '../types';

const BRANCHES = [
  'CSE – Data Science',
  'Computer Science',
  'Information Technology',
  'CSE – AI & ML',
  'ECE',
  'Mechanical Engineering',
  'Electrical & Electronics',
  'MCA',
];

const SPORTS: Sport[] = [
  'Cricket',
  'Football',
  'Valorant',
  'BGMI',
  'Badminton',
  'Table Tennis',
];

export const RegisterPage: React.FC = () => {
  const { registerWithApi } = useApp();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [branch, setBranch] = useState(BRANCHES[0]);
  const [section, setSection] = useState('CSE-DS-C');
  const [favoriteSport, setFavoriteSport] = useState<Sport>('Cricket');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.includes('@')) {
      setError('Please enter a valid college email address.');
      return;
    }
    if (rollNo.trim().length < 5) {
      setError('Please enter a valid college roll number.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setError('');
    setSubmitting(true);
    const result = await registerWithApi({
      name,
      email,
      password,
      rollNo,
      branch,
      section,
      favoriteSport,
    });
    setSubmitting(false);

    if (result.ok) {
      navigate('/fan');
    } else {
      setError(result.reason || 'Registration failed.');
    }
  };

  const inputCls =
    'w-full px-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D] focus:outline-none focus:ring-2 focus:ring-[#243B53]/20 focus:border-[#243B53]';

  return (
    <div className="max-w-2xl mx-auto bg-white border border-[#E2E8F0] rounded-lg p-6 sm:p-8 space-y-6">
      <div className="border-b border-[#EDF2F7] pb-4 space-y-1">
        <h1 className="text-2xl font-semibold text-[#24313D]">Student Registration</h1>
        <p className="text-sm text-[#667085]">
          Creates a real account via{' '}
          <code className="font-mono text-xs">POST /api/auth/register</code> with bcrypt password
          hashing in MongoDB.
        </p>
      </div>

      <div className="bg-[#F0F4F8] border border-[#CBD5E1] rounded-md px-4 py-3 text-xs text-[#24313D] flex items-start gap-2.5">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#486581]" />
        <p>
          For security, self-registered accounts are always assigned the <strong>Fan</strong> role
          by the server. An Organiser can promote accounts to Scorer or Organiser after sign-up.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="px-3.5 py-2.5 rounded-md bg-[#FCEEEE] border border-[#EBC8C8] text-xs font-medium text-[#A63232]"
          >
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
              placeholder="e.g., Raj Mahendra Yadav"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#24313D] mb-1.5">
              College Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@abes.ac.in"
              className={inputCls}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#24313D] mb-1.5">Roll Number</label>
            <input
              type="text"
              value={rollNo}
              onChange={(e) => setRollNo(e.target.value)}
              placeholder="2503215400225"
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#24313D] mb-1.5">Department</label>
            <select value={branch} onChange={(e) => setBranch(e.target.value)} className={inputCls}>
              {BRANCHES.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#24313D] mb-1.5">Section</label>
            <input
              type="text"
              value={section}
              onChange={(e) => setSection(e.target.value)}
              placeholder="CSE-DS-C"
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#24313D] mb-1.5">
            Favourite Sport / Esport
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#24313D] mb-1.5">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#24313D] mb-1.5">
              Confirm Password
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              className={inputCls}
            />
          </div>
        </div>

        <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-xs text-[#667085]">
            Already registered?{' '}
            <Link to="/login" className="font-medium text-[#243B53] hover:underline">
              Sign in here
            </Link>
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 text-sm font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43] transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            {submitting ? 'Creating account…' : 'Create Account'}
          </button>
        </div>
      </form>
    </div>
  );
};
