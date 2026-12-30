import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { api, setAuthToken } from '../lib/api.ts';
import { CAMPUS_ILLUSTRATION, type AuthUser } from '../lib/types.ts';
import { CampusLogo } from './CampusLogo.tsx';

type AuthMode = 'login' | 'register' | 'forgot' | 'admin';

interface AuthViewProps {
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Student Login
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Registration
  const [fullName, setFullName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('Computer Science');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Forgot password
  const [forgotEmail, setForgotEmail] = useState('');

  // Admin portal state
  const [adminSetupRequired, setAdminSetupRequired] = useState<boolean | null>(null);
  const [adminPassword, setAdminPassword] = useState('');
  const [claimName, setClaimName] = useState('CampusFind Administrator');
  const [claimEmail, setClaimEmail] = useState('admin@campus.edu');
  const [claimPassword, setClaimPassword] = useState('');
  const [claimConfirm, setClaimConfirm] = useState('');

  useEffect(() => {
    if (mode !== 'admin') return;
    let active = true;
    api
      .adminStatus()
      .then((res) => {
        if (active) setAdminSetupRequired(res.setupRequired);
      })
      .catch(() => {
        if (active) setAdminSetupRequired(false);
      });
    return () => {
      active = false;
    };
  }, [mode]);

  function switchMode(next: AuthMode) {
    setMode(next);
    setError('');
    setNotice('');
    setShowPassword(false);
  }

  async function handleStudentLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!identifier.trim() || !loginPassword) {
      setError('Please enter your student email or ID and password.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.login({ identifier: identifier.trim(), password: loginPassword });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in right now.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');

    const cleanName = fullName.trim();
    const cleanStudentId = studentId.trim().toUpperCase();
    const cleanEmail = email.trim().toLowerCase();
    const cleanDepartment = department.trim() || 'General Studies';

    if (cleanName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[A-Z0-9-]{4,24}$/.test(cleanStudentId)) {
      setError('Student ID must be 4–24 letters, numbers, or hyphens (no spaces or slashes).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid college email address.');
      return;
    }
    if (regPassword.length < 8 || regPassword.length > 128) {
      setError('Password must be between 8 and 128 characters long.');
      return;
    }
    if (regPassword !== confirmPassword) {
      setError('Password and confirm password do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.register({
        fullName: cleanName,
        studentId: cleanStudentId,
        email: cleanEmail,
        department: cleanDepartment,
        password: regPassword,
        confirmPassword,
      });
      // Redirect user to the Login page with success confirmation and pre-filled email
      setFullName('');
      setStudentId('');
      setEmail('');
      setDepartment('Computer Science');
      setRegPassword('');
      setConfirmPassword('');
      setIdentifier(cleanEmail);
      setLoginPassword('');
      setShowPassword(false);
      setError('');
      setNotice(
        res.message || 'Account created successfully! Please sign in with your college email or Student ID.',
      );
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await api.forgotPassword(forgotEmail.trim());
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit reset request.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminClaim(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (claimPassword.length < 8) {
      setError('Admin password must be at least 8 characters.');
      return;
    }
    if (claimPassword !== claimConfirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.claimAdmin({
        fullName: claimName.trim(),
        email: claimEmail.trim(),
        password: claimPassword,
        confirmPassword: claimConfirm,
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete admin setup.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await api.adminLogin(adminPassword);
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid administrator password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-white grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left Form Column */}
      <div className="lg:col-span-6 flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-16">
        <div className="flex items-center justify-between gap-4">
          <CampusLogo />
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'login' || mode === 'register' || mode === 'forgot'
                  ? 'bg-white text-[#142B4A] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Student
            </button>
            <button
              type="button"
              onClick={() => switchMode('admin')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'admin'
                  ? 'bg-white text-[#142B4A] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Admin
            </button>
          </div>
        </div>

        <div className="w-full max-w-md mx-auto py-10 animate-fade-in">
          {mode === 'login' && (
            <>
              <div className="mb-7">
                <h1 className="text-3xl font-bold tracking-tight text-[#142B4A] mb-2">
                  Welcome back to CampusFind
                </h1>
                <p className="text-[15px] text-slate-600 leading-relaxed">
                  Sign in with your college email or student ID to report belongings, check possible matches, and message reporters securely.
                </p>
              </div>

              {error && (
                <div className="mb-5 flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {notice && (
                <div className="mb-5 flex items-start gap-2.5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{notice}</span>
                </div>
              )}

              <form onSubmit={handleStudentLogin} className="space-y-4">
                <div>
                  <label htmlFor="login-identifier" className="block text-sm font-medium text-[#142B4A] mb-1.5">
                    College Email or Student ID
                  </label>
                  <input
                    id="login-identifier"
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="name@campus.edu or CS24-1042"
                    autoComplete="username"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB] transition"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="login-password" className="block text-sm font-medium text-[#142B4A]">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      className="w-full px-3.5 py-2.5 pr-11 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB] transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-[#142B4A] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  {loading ? 'Signing in...' : 'Sign In'}
                </button>
              </form>

              <div className="mt-6 pt-6 border-t border-slate-200 flex items-center justify-between text-sm">
                <span className="text-slate-600">New to CampusFind?</span>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  Create Account
                </button>
              </div>
            </>
          )}

          {mode === 'register' && (
            <>
              <div className="mb-6">
                <h1 className="text-3xl font-bold tracking-tight text-[#142B4A] mb-2">
                  Create student account
                </h1>
                <p className="text-[15px] text-slate-600">
                  Register with your university details to submit reports and recover items.
                </p>
              </div>

              {error && (
                <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {notice && (
                <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{notice}</span>
                </div>
              )}

              <form onSubmit={handleRegister} noValidate className="space-y-3.5">
                <div>
                  <label htmlFor="reg-name" className="block text-sm font-medium text-[#142B4A] mb-1">
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Priya Sharma"
                    autoComplete="name"
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="reg-student-id" className="block text-sm font-medium text-[#142B4A] mb-1">
                      Student ID
                    </label>
                    <input
                      id="reg-student-id"
                      type="text"
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      placeholder="CS25-0192"
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-dept" className="block text-sm font-medium text-[#142B4A] mb-1">
                      Department
                    </label>
                    <input
                      id="reg-dept"
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="Computer Science"
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-email" className="block text-sm font-medium text-[#142B4A] mb-1">
                    College Email
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@campus.edu"
                    autoComplete="email"
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="reg-password" className="block text-sm font-medium text-[#142B4A] mb-1">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        type={showPassword ? 'text' : 'password'}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Min. 8 chars"
                        autoComplete="new-password"
                        className="w-full px-3.5 py-2 pr-10 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#142B4A] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reg-confirm" className="block text-sm font-medium text-[#142B4A] mb-1">
                      Confirm Password
                    </label>
                    <input
                      id="reg-confirm"
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      autoComplete="new-password"
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer mt-2"
                >
                  {loading ? 'Creating account...' : 'Create Student Account'}
                </button>
              </form>

              <div className="mt-5 pt-5 border-t border-slate-200 flex items-center justify-between text-sm">
                <span className="text-slate-600">Already registered?</span>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </>
          )}

          {mode === 'forgot' && (
            <>
              <div className="mb-6">
                <h1 className="text-2xl font-bold tracking-tight text-[#142B4A] mb-2">
                  Reset your password
                </h1>
                <p className="text-[15px] text-slate-600 leading-relaxed">
                  Enter your registered college email address to receive instructions from the Student Affairs desk.
                </p>
              </div>

              {error && (
                <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {notice && (
                <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-lg bg-blue-50 border border-blue-200 text-sm text-[#142B4A]">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#2563EB]" />
                  <span>{notice}</span>
                </div>
              )}

              <form onSubmit={handleForgot} className="space-y-4">
                <div>
                  <label htmlFor="forgot-email" className="block text-sm font-medium text-[#142B4A] mb-1.5">
                    College Email
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="student@campus.edu"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  {loading ? 'Submitting...' : 'Request Reset Instructions'}
                </button>
              </form>

              <button
                type="button"
                onClick={() => switchMode('login')}
                className="mt-6 text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
              >
                Back to Sign In
              </button>
            </>
          )}

          {mode === 'admin' && (
            <>
              <div className="mb-6">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] mb-2">
                  <ShieldCheck className="w-4 h-4" />
                  Administration Portal
                </div>
                <h1 className="text-3xl font-bold tracking-tight text-[#142B4A] mb-2">
                  {adminSetupRequired ? 'Set up admin access' : 'Admin sign in'}
                </h1>
                <p className="text-[15px] text-slate-600 leading-relaxed">
                  {adminSetupRequired
                    ? 'Claim administrator access by choosing a strong password. This one-time setup locks once saved.'
                    : 'Manage campus reports, review ownership verification claims, and oversee student accounts.'}
                </p>
              </div>

              {error && (
                <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {adminSetupRequired === null ? (
                <div className="py-8 text-sm text-slate-500">Checking administrator status...</div>
              ) : adminSetupRequired ? (
                <form onSubmit={handleAdminClaim} className="space-y-3.5">
                  <div>
                    <label htmlFor="claim-name" className="block text-sm font-medium text-[#142B4A] mb-1">
                      Administrator Name
                    </label>
                    <input
                      id="claim-name"
                      type="text"
                      value={claimName}
                      onChange={(e) => setClaimName(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label htmlFor="claim-email" className="block text-sm font-medium text-[#142B4A] mb-1">
                      Administrator Email
                    </label>
                    <input
                      id="claim-email"
                      type="email"
                      value={claimEmail}
                      onChange={(e) => setClaimEmail(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label htmlFor="claim-pass" className="block text-sm font-medium text-[#142B4A] mb-1">
                      New Admin Password
                    </label>
                    <input
                      id="claim-pass"
                      type="password"
                      value={claimPassword}
                      onChange={(e) => setClaimPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      autoComplete="new-password"
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label htmlFor="claim-confirm" className="block text-sm font-medium text-[#142B4A] mb-1">
                      Confirm Password
                    </label>
                    <input
                      id="claim-confirm"
                      type="password"
                      value={claimConfirm}
                      onChange={(e) => setClaimConfirm(e.target.value)}
                      placeholder="Repeat password"
                      autoComplete="new-password"
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#142B4A] hover:bg-[#0F2138] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
                  >
                    {loading ? 'Setting up...' : 'Claim Admin Access'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleAdminLogin} className="space-y-4">
                  <div>
                    <label htmlFor="admin-pass" className="block text-sm font-medium text-[#142B4A] mb-1.5">
                      Administrator Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="admin-pass"
                        type={showPassword ? 'text' : 'password'}
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="Enter admin password"
                        autoComplete="current-password"
                        className="w-full pl-10 pr-11 py-2.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-[#142B4A] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#142B4A] hover:bg-[#0F2138] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
                  >
                    {loading ? 'Signing in...' : 'Sign In as Administrator'}
                  </button>
                </form>
              )}

              <div className="mt-6 pt-6 border-t border-slate-200 text-sm">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
                >
                  Switch to Student Sign In
                </button>
              </div>
            </>
          )}
        </div>

        <p className="text-xs text-slate-500">
          CampusFind · University Student Affairs Lost &amp; Found Office
        </p>
      </div>

      {/* Right Campus Illustration Column */}
      <div className="hidden lg:block lg:col-span-6 relative bg-[#142B4A] overflow-hidden">
        <img
          src={CAMPUS_ILLUSTRATION}
          alt="Sunlit university campus library courtyard"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F2138]/95 via-[#142B4A]/40 to-transparent" />
        <div className="relative z-10 h-full flex flex-col justify-end p-12 text-white">
          <p className="text-xs font-semibold tracking-wider text-blue-200 uppercase mb-3">
            Smart Campus Lost &amp; Found
          </p>
          <h2 className="text-3xl font-bold leading-tight mb-4 max-w-lg">
            Reuniting students with lost belongings faster and more securely.
          </h2>
          <p className="text-[15px] text-slate-200 max-w-lg leading-relaxed mb-8">
            Rule-based matching connects lost and found reports across every campus building while protecting personal contact details inside internal messages.
          </p>
          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/20 max-w-lg">
            <div>
              <p className="text-sm font-semibold text-white">01. Report</p>
              <p className="text-xs text-blue-100/90 mt-1">Post photos, category, and exact building.</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-white">02. Match</p>
              <p className="text-xs text-blue-100/90 mt-1">Automatic comparisons surface leads.</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-white">03. Return</p>
              <p className="text-xs text-blue-100/90 mt-1">Verify ownership and arrange handoff.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
