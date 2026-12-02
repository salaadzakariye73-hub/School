import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ShieldAlert,
  Search,
  Lock,
  QrCode,
  Globe,
  Sun,
  Moon,
  ArrowLeft,
  UserCheck,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { SchoolCrest } from '../components/ui/SchoolCrest';

interface CheckinStudentItem {
  _id: string;
  studentCode: string;
  fullName: string;
  checkedIn: boolean;
}

interface CheckinSessionData {
  sessionId: string;
  token: string;
  shortCode: string;
  schoolName: string;
  classId: string;
  className: string;
  date: string;
  statusToMark: 'Present' | 'Late';
  active: boolean;
  expired: boolean;
  closed: boolean;
  expiresAt: string;
  alreadyCheckedInFromThisDevice: boolean;
  deviceCheckedInStudent: { fullName: string; studentCode: string } | null;
  students: CheckinStudentItem[];
}

interface StudentCheckinPageProps {
  tokenOrCode: string;
  onExit?: () => void;
  embedded?: boolean;
  onCheckedInSuccess?: () => void;
}

function getOrCreateDeviceId(): string {
  const key = 'dugsiga_checkin_device_id';
  try {
    const existing = window.localStorage.getItem(key);
    if (existing && existing.length >= 8) return existing;
    const next =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(key, next);
    return next;
  } catch {
    return `dev-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function StudentCheckinPage({
  tokenOrCode,
  onExit,
  embedded = false,
  onCheckedInSuccess,
}: StudentCheckinPageProps) {
  const { theme, toggleTheme, lang, setLang } = useTheme();
  const [deviceId] = useState<string>(() => getOrCreateDeviceId());

  const [session, setSession] = useState<CheckinSessionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    fullName: string;
    studentCode: string;
    className: string;
    status: string;
    date: string;
  } | null>(null);

  const localLockKey = `dugsiga_qr_locked_${tokenOrCode}`;

  const loadSession = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/checkin/${encodeURIComponent(tokenOrCode)}`, {
        headers: {
          'x-device-id': deviceId,
        },
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to load check-in session.');
      }
      setSession(data as CheckinSessionData);

      // Sync local lock if backend confirms device already checked in
      if (data.alreadyCheckedInFromThisDevice && data.deviceCheckedInStudent) {
        try {
          window.localStorage.setItem(
            localLockKey,
            JSON.stringify(data.deviceCheckedInStudent)
          );
        } catch {
          // ignore
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load QR check-in session.');
    } finally {
      setLoading(false);
    }
  }, [tokenOrCode, deviceId, localLockKey]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const localLockedStudent = useMemo(() => {
    try {
      const raw = window.localStorage.getItem(localLockKey);
      if (!raw) return null;
      return JSON.parse(raw) as { fullName: string; studentCode: string };
    } catch {
      return null;
    }
  }, [localLockKey, successInfo]);

  const isDeviceLocked = Boolean(
    successInfo || session?.alreadyCheckedInFromThisDevice || localLockedStudent
  );

  const lockedStudentDisplay =
    successInfo || session?.deviceCheckedInStudent || localLockedStudent;

  const filteredStudents = useMemo(() => {
    if (!session) return [];
    const q = search.trim().toLowerCase();
    if (!q) return session.students;
    return session.students.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q)
    );
  }, [session, search]);

  const handleConfirmCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !selectedStudentId || isDeviceLocked) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch(`/api/checkin/${encodeURIComponent(tokenOrCode)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-device-id': deviceId,
        },
        credentials: 'include',
        body: JSON.stringify({
          studentId: selectedStudentId,
          deviceId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.code === 'DEVICE_ALREADY_USED' && data?.checkedInStudentName) {
          try {
            window.localStorage.setItem(
              localLockKey,
              JSON.stringify({ fullName: data.checkedInStudentName, studentCode: '' })
            );
          } catch {
            // ignore
          }
          await loadSession();
        }
        throw new Error(data?.error || 'Check-in rejected.');
      }

      const confirmed = {
        fullName: data.student.fullName as string,
        studentCode: data.student.studentCode as string,
        className: data.student.className as string,
        status: data.status as string,
        date: data.date as string,
      };
      setSuccessInfo(confirmed);
      try {
        window.localStorage.setItem(
          localLockKey,
          JSON.stringify({
            fullName: confirmed.fullName,
            studentCode: confirmed.studentCode,
          })
        );
      } catch {
        // ignore
      }
      onCheckedInSuccess?.();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Check-in rejected.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedStudent = session?.students.find((s) => s._id === selectedStudentId) || null;

  const content = (
    <div className={embedded ? 'space-y-4' : 'w-full max-w-xl mx-auto space-y-4'}>
      {loading ? (
        <div className="glass-card rounded-3xl p-8 text-center text-sm text-slate-600 dark:text-slate-300">
          {lang === 'so' ? 'Fadlan sug...' : 'Loading attendance session...'}
        </div>
      ) : error || !session ? (
        <div className="glass-card rounded-3xl p-6 text-center space-y-3 border border-rose-300/70 dark:border-rose-800">
          <ShieldAlert className="w-10 h-10 mx-auto text-rose-500" />
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {lang === 'so' ? 'QR Code-kan Lama Helin ama Waa Dhacay' : 'QR Session Unavailable'}
          </h2>
          <p className="text-sm text-rose-700 dark:text-rose-300">
            {error || (lang === 'so' ? 'Fadlan macallinka weydii QR cusub.' : 'Ask your teacher for an active QR code.')}
          </p>
          {onExit && (
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs font-semibold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === 'so' ? 'Ku laabo' : 'Back to Portal'}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="glass-card rounded-[28px] overflow-hidden">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 p-5 text-white">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-md border border-white/25 flex items-center justify-center shrink-0">
                  <QrCode className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-indigo-100 truncate">
                    {session.schoolName}
                  </div>
                  <h2 className="font-display text-lg font-bold truncate">
                    {session.className}
                  </h2>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xs font-mono font-semibold">{session.date}</div>
                <div className="text-[11px] text-indigo-100">
                  {session.statusToMark === 'Late'
                    ? lang === 'so'
                      ? 'Daahay (Late)'
                      : 'Late'
                    : lang === 'so'
                    ? 'Waan Joogaa (Present)'
                    : 'Present'}
                </div>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            {/* Case 1: Session Closed / Expired */}
            {!session.active && !isDeviceLocked && (
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-start gap-3">
                <Lock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-sm text-amber-800 dark:text-amber-200">
                  {session.expired
                    ? lang === 'so'
                      ? 'Waqtiga QR Code-kan waa dhammaaday. Fadlan la xiriir macallinka.'
                      : 'This QR attendance session has expired.'
                    : lang === 'so'
                    ? 'Macallinku wuu xiray QR Code-kan. Fadlan la hadal macallinka.'
                    : 'This QR attendance session was closed by the teacher.'}
                </div>
              </div>
            )}

            {/* Case 2: Device already checked in ONE student (1 Device = 1 Tick Lock!) */}
            {isDeviceLocked ? (
              <div className="py-5 px-4 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center space-y-3">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="font-display text-lg font-bold text-emerald-950 dark:text-emerald-100">
                  {lang === 'so' ? 'Waan Joogaa — Waa Lagu Xaadiriyay!' : 'Attendance Marked Successfully!'}
                </h3>
                {lockedStudentDisplay && (
                  <div className="inline-block px-4 py-2 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-emerald-200 dark:border-emerald-800 text-sm font-semibold text-slate-900 dark:text-white">
                    {lockedStudentDisplay.fullName}
                    {lockedStudentDisplay.studentCode
                      ? ` (${lockedStudentDisplay.studentCode})`
                      : ''}
                  </div>
                )}
                <div className="p-3 rounded-xl bg-white/75 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700 flex items-start gap-2.5 text-left text-xs text-slate-700 dark:text-slate-300">
                  <Lock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                  <span>
                    {lang === 'so'
                      ? 'Telefoonkan / qalabkan hal arday oo keliya ayuu xaadirin karaa fadhigan. Lama ogola inaad arday kale tick saarto.'
                      : 'Device lock active: This device can only mark attendance for one student per session. Marking another student is blocked.'}
                  </span>
                </div>
              </div>
            ) : (
              session.active && (
                <form onSubmit={handleConfirmCheckin} className="space-y-4">
                  <div className="p-3 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/35 border border-indigo-200/80 dark:border-indigo-800/70 text-xs text-indigo-900 dark:text-indigo-200 flex items-start gap-2.5">
                    <UserCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <span>
                      {lang === 'so'
                        ? 'Raadi magacaaga hoos ka muuqda, dooro, ka dibna taabo "Waan Joogaa". Hal qof oo keliya ayaad telefoonkan ka xaadirin kartaa.'
                        : 'Search for your name below, select it, and tap "Present". Only one student can be marked from this device.'}
                    </span>
                  </div>

                  {submitError && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs sm:text-sm text-rose-700 dark:text-rose-300 flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  {/* Search Student Name */}
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={
                        lang === 'so'
                          ? 'Raadi magacaaga ama Student ID...'
                          : 'Search your full name or Student ID...'
                      }
                      autoFocus
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-800 text-sm"
                    />
                  </div>

                  {/* Class Student List */}
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white/75 dark:bg-slate-900/60">
                    {filteredStudents.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        {lang === 'so' ? 'Arday laguma helin.' : 'No matching student found.'}
                      </div>
                    ) : (
                      filteredStudents.map((st) => {
                        const isSelected = selectedStudentId === st._id;
                        return (
                          <button
                            key={st._id}
                            type="button"
                            disabled={st.checkedIn || submitting}
                            onClick={() => {
                              setSelectedStudentId(st._id);
                              setSubmitError(null);
                            }}
                            className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors ${
                              st.checkedIn
                                ? 'opacity-60 cursor-not-allowed bg-slate-50/70 dark:bg-slate-800/30'
                                : isSelected
                                ? 'bg-indigo-50 dark:bg-indigo-950/60'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                                {st.fullName}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                {st.studentCode}
                              </div>
                            </div>

                            {st.checkedIn ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold shrink-0">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{lang === 'so' ? 'Jooga ✓' : 'Checked In'}</span>
                              </span>
                            ) : (
                              <span
                                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                  isSelected
                                    ? 'border-indigo-600 bg-indigo-600 text-white'
                                    : 'border-slate-300 dark:border-slate-600'
                                }`}
                              >
                                {isSelected && <CheckCircle2 className="w-3.5 h-3.5" />}
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>

                  {/* Confirm Tick Button */}
                  <button
                    type="submit"
                    disabled={!selectedStudent || submitting}
                    className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-sm font-bold shadow-lg shadow-indigo-500/25 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {submitting
                        ? lang === 'so'
                          ? 'Waa la keydinayaa...'
                          : 'Confirming...'
                        : selectedStudent
                        ? lang === 'so'
                          ? `Waan Joogaa — ${selectedStudent.fullName}`
                          : `I Am Present — ${selectedStudent.fullName}`
                        : lang === 'so'
                        ? 'Dooro Magacaaga si Aad u Dhahdo Waan Joogaa'
                        : 'Select Your Name to Mark Present'}
                    </span>
                  </button>
                </form>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );

  if (embedded) {
    return content;
  }

  return (
    <div className="min-h-screen app-ambient-bg p-4 sm:p-6 flex flex-col text-slate-900 dark:text-slate-100">
      <div className="max-w-xl w-full mx-auto flex items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-white dark:border-white/10 flex items-center justify-center shadow-xs">
            <SchoolCrest className="w-6 h-6" />
          </div>
          {onExit && (
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-card text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === 'so' ? 'Bogga Hore' : 'Portal'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-full border border-white/90 dark:border-white/15 p-0.5 bg-white/75 dark:bg-slate-800/80">
            <Globe className="w-3.5 h-3.5 text-indigo-500 mx-1.5 hidden sm:block" />
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-2 py-0.5 text-xs font-semibold rounded-full ${
                lang === 'en' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang('so')}
              className={`px-2 py-0.5 text-xs font-semibold rounded-full ${
                lang === 'so' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              SO
            </button>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="w-8 h-8 rounded-full border border-white/90 dark:border-white/15 bg-white/80 dark:bg-slate-800/80 flex items-center justify-center"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="flex-1 flex items-start sm:items-center justify-center">{content}</div>
    </div>
  );
}
