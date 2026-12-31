import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Info, Shield, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { authApi } from '../services/api';

export const LoginPage: React.FC = () => {
  const { loginWithApi, bootstrapOrganiserWithApi, dbConnected } = useApp();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'bootstrap'>('login');
  const [hasOrganiser, setHasOrganiser] = useState<boolean | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [orgName, setOrgName] = useState('');
  const [orgRollNo, setOrgRollNo] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    authApi
      .bootstrapStatus()
      .then((res) => {
        if (active) setHasOrganiser(res.hasOrganiser);
      })
      .catch(() => {
        if (active) setHasOrganiser(null);
      });
    return () => {
      active = false;
    };
  }, [dbConnected]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes('@')) {
      setError('Please enter a valid college email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setError('');
    setSubmitting(true);
    const result = await loginWithApi(email, password);
    setSubmitting(false);

    if (result.ok && result.user) {
      const role = result.user.role;
      navigate(role === 'organiser' ? '/organiser' : role === 'scorer' ? '/scorer' : '/fan');
    } else {
      setError(result.reason || 'Unable to sign in.');
    }
  };

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (orgName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setError('');
    setSubmitting(true);
    const result = await bootstrapOrganiserWithApi({
      name: orgName,
      email,
      password,
      rollNo: orgRollNo || undefined,
    });
    setSubmitting(false);

    if (result.ok) {
      setHasOrganiser(true);
      navigate('/organiser');
    } else {
      setError(result.reason || 'Unable to complete first-time setup.');
    }
  };

  const inputCls =
    'w-full px-3 py-2.5 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D] focus:outline-none focus:ring-2 focus:ring-[#243B53]/20 focus:border-[#243B53]';

  return (
    <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
      <div className="bg-[#F0F4F8] border-b md:border-b-0 md:border-r border-[#E2E8F0] p-8 flex flex-col justify-between gap-8">
        <div className="space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-md bg-[#243B53] text-white flex items-center justify-center">
              <Shield className="w-4 h-4" />
            </span>
            <span className="text-lg font-bold text-[#243B53]">BracketBuzz</span>
          </div>
          <h1 className="text-2xl font-semibold text-[#24313D] leading-snug">
            Authenticated access for campus tournaments
          </h1>
          <p className="text-sm text-[#667085] leading-relaxed">
            Sign in with your registered email and password. Roles (Organiser, Scorer, Fan) are
            verified server-side from MongoDB using bcrypt and JWT tokens.
          </p>
        </div>

        <div className="bg-white border border-[#CBD5E1] rounded-lg p-4 text-xs text-[#667085] space-y-1.5">
          <p className="font-semibold text-[#243B53] flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5" /> New to this database?
          </p>
          <p className="leading-relaxed">
            Accounts must be registered in MongoDB before signing in. On a fresh database, you can
            claim the first <strong className="text-[#24313D]">Organiser</strong> account right here
            (one-time setup) or use <strong className="text-[#24313D]">Register</strong> for a
            student Fan account.
          </p>
        </div>
      </div>

      <div className="p-8 space-y-5">
        {hasOrganiser === false && (
          <div className="bg-[#FEF7E6] border border-[#EBD59E] rounded-lg p-3.5 text-xs text-[#92600A] space-y-2">
            <p className="font-semibold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> First-time setup required
            </p>
            <p>
              No organiser account exists in MongoDB yet. Create your first Organiser account now
              (locks permanently after creation).
            </p>
            <button
              type="button"
              onClick={() => {
                setError('');
                setMode(mode === 'login' ? 'bootstrap' : 'login');
              }}
              className="font-semibold text-[#243B53] underline"
            >
              {mode === 'login' ? 'Create First Organiser Account' : 'Back to Sign In'}
            </button>
          </div>
        )}

        <div>
          <h2 className="text-xl font-semibold text-[#24313D]">
            {mode === 'bootstrap' ? 'First-Run Organiser Setup' : 'Sign In'}
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            {mode === 'bootstrap'
              ? 'Creates the first Organiser account in MongoDB.'
              : 'Enter your account credentials to continue.'}
          </p>
        </div>

        <form onSubmit={mode === 'bootstrap' ? handleBootstrap : handleLogin} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="px-3 py-2.5 rounded-md bg-[#FCEEEE] border border-[#EBC8C8] text-xs font-medium text-[#A63232]"
            >
              {error}
            </div>
          )}

          {mode === 'bootstrap' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="org-name"
                  className="block text-xs font-medium text-[#24313D] mb-1.5"
                >
                  Full Name
                </label>
                <input
                  id="org-name"
                  type="text"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="Your name"
                  className={inputCls}
                />
              </div>
              <div>
                <label
                  htmlFor="org-roll"
                  className="block text-xs font-medium text-[#24313D] mb-1.5"
                >
                  Roll / Staff ID
                </label>
                <input
                  id="org-roll"
                  type="text"
                  value={orgRollNo}
                  onChange={(e) => setOrgRollNo(e.target.value)}
                  placeholder="Optional"
                  className={`${inputCls} font-mono`}
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="login-email" className="block text-xs font-medium text-[#24313D] mb-1.5">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@abes.ac.in"
              className={inputCls}
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-[#24313D] mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPass ? 'text' : 'password'}
                autoComplete={mode === 'bootstrap' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'bootstrap' ? 'Minimum 6 characters' : 'Enter your password'}
                className={`${inputCls} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7B8794] hover:text-[#24313D]"
                aria-label={showPass ? 'Hide password' : 'Show password'}
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 text-sm font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43] transition-colors disabled:opacity-60"
          >
            {submitting
              ? mode === 'bootstrap'
                ? 'Creating organiser…'
                : 'Signing in…'
              : mode === 'bootstrap'
                ? 'Create First Organiser Account'
                : 'Sign In'}
          </button>
        </form>

        <p className="text-xs text-[#667085] text-center">
          New student?{' '}
          <Link to="/register" className="font-medium text-[#243B53] hover:underline">
            Register a Fan account
          </Link>
        </p>
      </div>
    </div>
  );
};
