import React, { useEffect, useState } from 'react';
import {
  Sun,
  Moon,
  RefreshCw,
  Database,
  ShieldCheck,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  Globe,
  MailCheck,
  ArrowLeft,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { SchoolCrest } from '../components/ui/SchoolCrest';
import type { UserRole } from '../types';

export function LoginPage() {
  const { dbStatus, checkingStatus, checkStatus, login, verifyTeacherEmail, resendTeacherCode, setupAdmin } =
    useAuth();
  const { theme, toggleTheme, lang, setLang, tr } = useTheme();

  const [selectedRole, setSelectedRole] = useState<UserRole>('admin');
  const [schoolName, setSchoolName] = useState('Al-Najax School');
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const [verificationStep, setVerificationStep] = useState<{
    challengeToken: string;
    maskedEmail: string;
  } | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      const result = await login(identifier.trim(), password, selectedRole);
      if (result.requiresEmailVerification && result.challengeToken) {
        setVerificationStep({
          challengeToken: result.challengeToken,
          maskedEmail: result.maskedEmail || 'your Gmail',
        });
        setOtpCode('');
        setResendCooldown(30);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verificationStep) return;
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      await verifyTeacherEmail(verificationStep.challengeToken, otpCode.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendCode = async () => {
    if (!verificationStep || resendCooldown > 0 || resending) return;
    setError(null);
    setInfoMessage(null);
    setResending(true);
    try {
      const res = await resendTeacherCode(verificationStep.challengeToken);
      setVerificationStep((prev) =>
        prev ? { ...prev, maskedEmail: res.maskedEmail || prev.maskedEmail } : prev
      );
      setOtpCode('');
      setResendCooldown(30);
      setInfoMessage(tr('resendCodeSentMsg'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resend verification code.');
    } finally {
      setResending(false);
    }
  };

  const handleBackFromVerification = () => {
    setVerificationStep(null);
    setOtpCode('');
    setError(null);
    setInfoMessage(null);
    setResendCooldown(0);
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await setupAdmin({
        schoolName: schoolName.trim(),
        name: name.trim(),
        email: email.trim(),
        password,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const roleTabs: Array<{ role: UserRole; label: string }> = [
    { role: 'admin', label: tr('roleAdmin') },
    { role: 'teacher', label: tr('roleTeacher') },
    { role: 'student', label: tr('roleStudent') },
    { role: 'parent', label: tr('roleParent') },
    { role: 'accountant', label: tr('roleAccountant') },
  ];

  const portalHighlights =
    lang === 'so'
      ? [
          'Maamulka Ardayda, Macallimiinta & Fasalada',
          'Xaadirinta QR-ka & Jadwalka Imtixaanka',
          'EVC Plus, Zaad, Sahal & Rasiidyo Daabacan',
          'Bogga Gaarka ah ee Waalidka & Ardayga',
        ]
      : [
          'Students, Teachers, Classes & Excel Imports',
          'QR Scan Attendance & Examination Timetables',
          'EVC Plus, Zaad, Sahal & Printable Fee Receipts',
          'Dedicated Portals for Parents & Students',
        ];

  return (
    <div className="min-h-screen flex flex-col app-ambient-bg text-slate-900 dark:text-slate-100">
      {/* Top Utility Bar */}
      <div className="flex items-center justify-between px-4 sm:px-8 py-4 max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-blue-600 p-0.5 shadow-md shadow-indigo-500/25 flex items-center justify-center">
            <div className="w-full h-full rounded-[14px] bg-white/95 dark:bg-slate-950/90 flex items-center justify-center">
              <SchoolCrest className="w-7 h-7" />
            </div>
          </div>
          <div>
            <div className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-tight">
              {tr('appName')}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300 hidden sm:block">
              {tr('schoolPortal')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center rounded-full border border-white/90 dark:border-white/15 p-0.5 bg-white/75 dark:bg-slate-800/80 shadow-xs">
            <Globe className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-300 mx-1.5 hidden sm:block" />
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-full transition-all whitespace-nowrap shrink-0 ${
                lang === 'en'
                  ? 'bg-gradient-to-r from-indigo-500 to-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang('so')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-full transition-all whitespace-nowrap shrink-0 ${
                lang === 'so'
                  ? 'bg-gradient-to-r from-indigo-500 to-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              SO
            </button>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="w-9 h-9 rounded-full border border-white/90 dark:border-white/15 bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-amber-300 hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center shadow-xs transition-all"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Centered Split Stage */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-[30px] overflow-hidden glass-shell saas-fade-in">
          {/* Left Luminous Brand Column */}
          <div className="hidden lg:flex lg:col-span-5 flex-col justify-between p-8 bg-gradient-to-br from-indigo-600 via-violet-600 to-blue-700 text-white relative overflow-hidden">
            <div className="absolute -left-16 -top-16 w-56 h-56 rounded-full bg-white/15 blur-2xl pointer-events-none" />
            <div className="absolute -right-12 -bottom-12 w-64 h-64 rounded-full bg-pink-400/25 blur-2xl pointer-events-none" />

            <div className="relative space-y-6">
              <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-md flex items-center justify-center shadow-lg">
                <SchoolCrest className="w-9 h-9" />
              </div>

              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-widest text-indigo-100/90">
                  {tr('schoolPortal')}
                </div>
                <h1 className="font-display text-2xl font-bold tracking-tight leading-snug text-white">
                  {tr('appName')}
                </h1>
                <p className="text-sm text-indigo-50/90 leading-relaxed">
                  {lang === 'so'
                    ? 'Nidaam casri ah oo fudud, ammaan ah, loona dhisay dugsiyada Soomaaliya.'
                    : 'Clean, role-based academic, attendance, examination, and fee operations built for schools in Somalia.'}
                </p>
              </div>

              <div className="space-y-3 pt-2">
                {portalHighlights.map((item) => (
                  <div key={item} className="flex items-start gap-2.5 text-sm text-white/95">
                    <CheckCircle2 className="w-4 h-4 text-sky-200 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="relative pt-6 border-t border-white/20 text-xs text-indigo-100/90 flex items-center justify-between gap-2">
              <span>{lang === 'so' ? 'Af-Soomaali & English' : 'Somali & English'}</span>
              <span className="font-mono">EVC · Zaad · Sahal</span>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-center bg-white/55 dark:bg-slate-900/55 backdrop-blur-xl">
            {checkingStatus ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                {tr('loading')}
              </div>
            ) : !dbStatus?.dbConfigured || !dbStatus?.dbConnected ? (
              <div className="space-y-4">
                <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-700 dark:text-amber-300">
                  <Database className="w-5 h-5" />
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  {!dbStatus?.dbConfigured
                    ? tr('dbNotConfiguredTitle')
                    : tr('dbDisconnectedTitle')}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {tr('dbNotConfiguredDesc')}
                </p>
                {dbStatus?.dbError && (
                  <div className="p-3 rounded-xl bg-white/75 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-300 break-words">
                    {dbStatus.dbError}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => void checkStatus()}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-sm font-semibold shadow-md shadow-indigo-500/25 transition-all"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>{tr('retryConnection')}</span>
                </button>
              </div>
            ) : dbStatus.needsSetup ? (
              <form onSubmit={handleSetup} className="space-y-4">
                <div className="flex items-center gap-3 mb-1">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/25">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                      {tr('firstRunTitle')}
                    </h2>
                  </div>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {tr('firstRunDesc')}
                </p>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">
                    {error}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300 mb-1.5">
                    {tr('schoolNameLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/90 dark:border-slate-700 bg-white/85 dark:bg-slate-800/90 text-sm shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300 mb-1.5">
                    {tr('fullName')}
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ahmed Hassan"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/90 dark:border-slate-700 bg-white/85 dark:bg-slate-800/90 text-sm shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300 mb-1.5">
                    {tr('email')}
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@school.so"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/90 dark:border-slate-700 bg-white/85 dark:bg-slate-800/90 text-sm shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300 mb-1.5">
                    {tr('password')}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-white/90 dark:border-slate-700 bg-white/85 dark:bg-slate-800/90 text-sm shadow-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-sm font-semibold disabled:opacity-60 transition-all shadow-md shadow-indigo-500/25"
                >
                  {submitting ? tr('loading') : tr('createAdminBtn')}
                </button>
              </form>
            ) : verificationStep ? (
              <form onSubmit={handleVerifyCode} className="space-y-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/25 shrink-0">
                    <MailCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                      {tr('teacherVerifyTitle')}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      {tr('teacherVerifySubtitle')}
                    </p>
                  </div>
                </div>

                <div className="px-3.5 py-2.5 rounded-xl bg-indigo-50/90 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-800/80 flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                    {verificationStep.maskedEmail}
                  </span>
                  <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                    Gmail · Resend
                  </span>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">
                    {error}
                  </div>
                )}

                {infoMessage && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-700 dark:text-emerald-300">
                    {infoMessage}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300 mb-1.5">
                    {tr('verificationCodeLabel')}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    autoFocus
                    required
                    placeholder="000000"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full px-4 py-3 rounded-xl border border-white/90 dark:border-slate-700 bg-white/90 dark:bg-slate-800/90 text-center font-mono text-2xl font-bold tracking-[0.45em] text-slate-900 dark:text-white shadow-xs"
                  />
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                    {tr('codeExpiresHint')}
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={submitting || otpCode.length !== 6}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-sm font-semibold disabled:opacity-60 transition-all shadow-md shadow-indigo-500/25"
                >
                  {submitting ? tr('verifyingCode') : tr('verifyAndSignInBtn')}
                </button>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleBackFromVerification}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{tr('backToSignInBtn')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleResendCode()}
                    disabled={resendCooldown > 0 || resending}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 disabled:opacity-50 transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                    <span>
                      {tr('resendCodeBtn')}
                      {resendCooldown > 0 ? ` (${resendCooldown}s)` : ''}
                    </span>
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/25 shrink-0">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                      {tr('loginTitle')}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      {tr('loginSubtitle')}
                    </p>
                  </div>
                </div>

                {/* 5 Separate Role Access Tabs */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-white/75 dark:bg-slate-800/80 border border-white/90 dark:border-slate-700/80">
                  {roleTabs.map((item) => (
                    <button
                      key={item.role}
                      type="button"
                      onClick={() => {
                        setSelectedRole(item.role);
                        setError(null);
                        setInfoMessage(null);
                      }}
                      className={`px-2.5 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                        selectedRole === item.role
                          ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm shadow-indigo-500/25'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">
                    {error}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300 mb-1.5">
                    {selectedRole === 'student'
                      ? tr('loginIdentifierStudent')
                      : selectedRole === 'parent'
                      ? tr('loginIdentifierParent')
                      : tr('loginIdentifierStaff')}
                  </label>
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    placeholder={selectedRole === 'student' ? '01' : 'username or email'}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/90 dark:border-slate-700 bg-white/85 dark:bg-slate-800/90 text-sm shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300 mb-1.5">
                    {tr('password')}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-white/90 dark:border-slate-700 bg-white/85 dark:bg-slate-800/90 text-sm shadow-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-sm font-semibold disabled:opacity-60 transition-all shadow-md shadow-indigo-500/25"
                >
                  {submitting ? tr('signingIn') : tr('signIn')}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
