import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Keyboard,
  QrCode,
  Volume2,
  VolumeX,
  AlertCircle,
  MonitorPlay,
  Maximize2,
  StopCircle,
  RefreshCw,
  Copy,
  Check,
  Users,
  ShieldCheck,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { apiRequest } from '../../utils/api';
import { Modal } from '../ui/Modal';
import type { AttendanceStatus, Classroom } from '../../types';

interface ScanAttendanceTabProps {
  classes: Classroom[];
}

interface LiveQrSession {
  _id: string;
  token: string;
  shortCode: string;
  classId: string;
  className: string;
  date: string;
  statusToMark: 'Present' | 'Late';
  active: boolean;
  expiresAt: string;
  createdByName: string;
  totalStudents: number;
  checkedInCount: number;
  checkins: Array<{
    studentId: string;
    studentCode: string;
    fullName: string;
    checkedInAt: string;
  }>;
}

interface ScanApiResult {
  ok: boolean;
  alreadyMarked: boolean;
  student: {
    _id: string;
    studentId: string;
    fullName: string;
    photoUrl?: string;
    classId: string;
    className: string;
  };
  status: AttendanceStatus;
  date: string;
  scannedAt: string;
  classSummary: {
    total: number;
    present: number;
    late: number;
    absent: number;
    excused: number;
  };
}

interface SessionScanEntry {
  id: string;
  time: string;
  studentCode: string;
  fullName: string;
  className: string;
  status: AttendanceStatus;
  alreadyMarked: boolean;
  classSummary: ScanApiResult['classSummary'];
}

function playBeepTone(kind: 'success' | 'warning' | 'error') {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'success') {
      osc.frequency.value = 880;
      gain.gain.value = 0.08;
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    } else if (kind === 'warning') {
      osc.frequency.value = 620;
      gain.gain.value = 0.07;
      osc.start();
      osc.stop(ctx.currentTime + 0.14);
    } else {
      osc.frequency.value = 260;
      gain.gain.value = 0.09;
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    }

    setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 350);
  } catch {
    // Ignore audio context restriction errors
  }
}

export function ScanAttendanceTab({ classes }: ScanAttendanceTabProps) {
  const { tr, lang } = useTheme();
  const [scanMode, setScanMode] = useState<'classroomQr' | 'cardScanner'>('classroomQr');

  // === Primary Mode: Classroom Screen QR Broadcast ===
  const [qrClassId, setQrClassId] = useState<string>(() => classes[0]?._id || '');
  const [qrDate, setQrDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [qrStatus, setQrStatus] = useState<'Present' | 'Late'>('Present');
  const [qrDuration, setQrDuration] = useState(60);
  const [liveSession, setLiveSession] = useState<LiveQrSession | null>(null);
  const [qrImageUrl, setQrImageUrl] = useState<string>('');
  const [startingSession, setStartingSession] = useState(false);
  const [closingSession, setClosingSession] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [projectorOpen, setProjectorOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!qrClassId && classes.length > 0) {
      setQrClassId(classes[0]._id);
    }
  }, [classes, qrClassId]);

  const checkinUrl = liveSession
    ? `${window.location.origin}/?checkin=${encodeURIComponent(liveSession.token)}`
    : '';

  // Generate high-res QR PNG Data URL whenever session token changes
  useEffect(() => {
    let cancelled = false;
    if (!checkinUrl) {
      setQrImageUrl('');
      return;
    }
    QRCode.toDataURL(checkinUrl, {
      width: 640,
      margin: 2,
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setQrImageUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrImageUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [checkinUrl]);

  const fetchActiveSession = useCallback(async () => {
    if (!qrClassId || !qrDate) return;
    try {
      const data = await apiRequest<{ session: LiveQrSession | null }>(
        `/api/attendance/qr-session?classId=${encodeURIComponent(qrClassId)}&date=${encodeURIComponent(qrDate)}`
      );
      setLiveSession(data.session);
    } catch {
      // Ignore background poll error
    }
  }, [qrClassId, qrDate]);

  useEffect(() => {
    if (scanMode === 'classroomQr' && qrClassId && qrDate) {
      void fetchActiveSession();
    }
  }, [scanMode, qrClassId, qrDate, fetchActiveSession]);

  // Poll every 3s while live QR session is active so teacher sees students ticking Present live
  useEffect(() => {
    if (scanMode !== 'classroomQr' || !liveSession?.active) return;
    const timer = window.setInterval(() => {
      void fetchActiveSession();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [scanMode, liveSession?.active, fetchActiveSession]);

  const handleStartQrSession = async (forceNew = false) => {
    if (!qrClassId || !qrDate) return;
    setStartingSession(true);
    setQrError(null);
    try {
      const session = await apiRequest<LiveQrSession>('/api/attendance/qr-session', {
        method: 'POST',
        body: JSON.stringify({
          classId: qrClassId,
          date: qrDate,
          statusToMark: qrStatus,
          durationMinutes: qrDuration,
          forceNew,
        }),
      });
      setLiveSession(session);
    } catch (err) {
      setQrError(err instanceof Error ? err.message : 'Failed to start QR session.');
    } finally {
      setStartingSession(false);
    }
  };

  const handleCloseQrSession = async () => {
    if (!liveSession) return;
    setClosingSession(true);
    setQrError(null);
    try {
      await apiRequest(`/api/attendance/qr-session/${liveSession._id}/close`, {
        method: 'PATCH',
      });
      setLiveSession(null);
      setProjectorOpen(false);
    } catch (err) {
      setQrError(err instanceof Error ? err.message : 'Failed to close QR session.');
    } finally {
      setClosingSession(false);
    }
  };

  const handleCopyCheckinLink = async () => {
    if (!checkinUrl) return;
    try {
      await navigator.clipboard.writeText(checkinUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  // === Secondary Mode: Staff ID Card Scanner ===
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [classScope, setClassScope] = useState('');
  const [scanStatus, setScanStatus] = useState<AttendanceStatus>('Present');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [manualCode, setManualCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<ScanApiResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [sessionHistory, setSessionHistory] = useState<SessionScanEntry[]>([]);

  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const qrRegionId = 'dugsiga-qr-reader';
  const scannerInstanceRef = useRef<Html5Qrcode | null>(null);
  const lastDecodedRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const processingScanRef = useRef(false);

  const submitScannedCode = useCallback(
    async (rawCode: string, fromCamera = false) => {
      const trimmed = rawCode.trim();
      if (!trimmed || processingScanRef.current) return;

      const now = Date.now();
      if (
        fromCamera &&
        lastDecodedRef.current.code === trimmed &&
        now - lastDecodedRef.current.at < 2600
      ) {
        return;
      }

      lastDecodedRef.current = { code: trimmed, at: now };
      processingScanRef.current = true;
      setSubmitting(true);
      setScanError(null);

      try {
        const res = await apiRequest<ScanApiResult>('/api/attendance/scan', {
          method: 'POST',
          body: JSON.stringify({
            code: trimmed,
            date,
            status: scanStatus,
            classId: classScope || undefined,
          }),
        });

        setLastResult(res);
        setManualCode('');
        if (soundEnabled) {
          playBeepTone(res.alreadyMarked ? 'warning' : 'success');
        }

        setSessionHistory((prev) => [
          {
            id: `${res.student._id}-${Date.now()}`,
            time: new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
            studentCode: res.student.studentId,
            fullName: res.student.fullName,
            className: res.student.className,
            status: res.status,
            alreadyMarked: res.alreadyMarked,
            classSummary: res.classSummary,
          },
          ...prev.slice(0, 49),
        ]);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Scan failed.';
        setScanError(msg);
        if (soundEnabled) {
          playBeepTone('error');
        }
      } finally {
        processingScanRef.current = false;
        setSubmitting(false);
        if (!fromCamera) {
          manualInputRef.current?.focus();
        }
      }
    },
    [date, scanStatus, classScope, soundEnabled]
  );

  const submitScanRef = useRef(submitScannedCode);
  submitScanRef.current = submitScannedCode;

  const stopCamera = useCallback(async () => {
    const scanner = scannerInstanceRef.current;
    scannerInstanceRef.current = null;
    setCameraActive(false);
    setCameraStarting(false);
    if (scanner) {
      try {
        if (scanner.isScanning) {
          await scanner.stop();
        }
      } catch {
        // Ignore stop errors
      }
      try {
        scanner.clear();
      } catch {
        // Ignore clear errors
      }
    }
  }, []);

  const startCamera = async () => {
    if (cameraActive || cameraStarting) return;
    setCameraError(null);
    setCameraStarting(true);
    try {
      const scanner = new Html5Qrcode(qrRegionId);
      scannerInstanceRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 220, height: 220 },
          aspectRatio: 1.0,
        },
        (decodedText) => {
          void submitScanRef.current(decodedText, true);
        },
        () => {
          // Ignore per-frame decode misses
        }
      );
      setCameraActive(true);
    } catch (err) {
      scannerInstanceRef.current = null;
      setCameraActive(false);
      setCameraError(err instanceof Error ? err.message : tr('cameraPermissionError'));
    } finally {
      setCameraStarting(false);
    }
  };

  useEffect(() => {
    if (scanMode !== 'cardScanner') {
      void stopCamera();
    }
  }, [scanMode, stopCamera]);

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  const progressPct =
    liveSession && liveSession.totalStudents > 0
      ? Math.min(100, Math.round((liveSession.checkedInCount / liveSession.totalStudents) * 100))
      : 0;

  return (
    <div className="space-y-4">
      {/* Scan Mode Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setScanMode('classroomQr')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
            scanMode === 'classroomQr'
              ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-md shadow-indigo-500/25'
              : 'glass-card text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
          }`}
        >
          <MonitorPlay className="w-4 h-4" />
          <span>
            {lang === 'so'
              ? 'QR Code-ka Shaashadda (Ardayga Ayaa Scan Garaynaya)'
              : 'Classroom Screen QR (Student Self Check-in)'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setScanMode('cardScanner')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
            scanMode === 'cardScanner'
              ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-md shadow-indigo-500/25'
              : 'glass-card text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
          }`}
        >
          <Camera className="w-4 h-4" />
          <span>{lang === 'so' ? 'Scan Kaarka Ardayga' : 'Staff ID Card Scanner'}</span>
        </button>
      </div>

      {scanMode === 'classroomQr' ? (
        <div className="space-y-4">
          {/* Teacher Controls Bar */}
          <div className="glass-card rounded-2xl p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {tr('selectClass')}
                </label>
                <select
                  value={qrClassId}
                  onChange={(e) => setQrClassId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  {classes.map((cls) => (
                    <option key={cls._id} value={cls._id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {tr('selectDate')}
                </label>
                <input
                  type="date"
                  value={qrDate}
                  onChange={(e) => setQrDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {tr('status')}
                </label>
                <div className="flex rounded-xl border border-slate-300 dark:border-slate-700 p-0.5 bg-white/80 dark:bg-slate-800">
                  {(['Present', 'Late'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setQrStatus(st)}
                      className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        qrStatus === st
                          ? st === 'Present'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {st === 'Present' ? tr('present') : tr('late')}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {lang === 'so' ? 'Muddada QR-ka' : 'QR Validity'}
                </label>
                <select
                  value={qrDuration}
                  onChange={(e) => setQrDuration(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  <option value={15}>15 {lang === 'so' ? 'Daqiiqo' : 'Minutes'}</option>
                  <option value={30}>30 {lang === 'so' ? 'Daqiiqo' : 'Minutes'}</option>
                  <option value={60}>60 {lang === 'so' ? 'Daqiiqo' : 'Minutes'}</option>
                  <option value={120}>2 {lang === 'so' ? 'Saacadood' : 'Hours'}</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!liveSession ? (
                <button
                  type="button"
                  onClick={() => void handleStartQrSession(false)}
                  disabled={startingSession || !qrClassId}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-sm font-semibold shadow-md shadow-indigo-500/25 disabled:opacity-50 whitespace-nowrap"
                >
                  <QrCode className="w-4 h-4" />
                  <span>
                    {startingSession
                      ? tr('loading')
                      : lang === 'so'
                      ? 'Daar QR Code-ka Shaashadda'
                      : 'Display Class QR Code'}
                  </span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void handleStartQrSession(true)}
                    disabled={startingSession}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-800 text-xs font-semibold hover:bg-white dark:hover:bg-slate-700 whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{lang === 'so' ? 'QR Cusub' : 'New QR'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCloseQrSession()}
                    disabled={closingSession}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    <StopCircle className="w-4 h-4" />
                    <span>{lang === 'so' ? 'Xir QR-ka' : 'Stop QR'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {qrError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">
              {qrError}
            </div>
          )}

          {!liveSession ? (
            <div className="glass-card rounded-[26px] p-10 text-center space-y-3">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white flex items-center justify-center shadow-lg shadow-indigo-500/25">
                <QrCode className="w-8 h-8" />
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {lang === 'so'
                  ? 'Shaashadda Ka Daar QR Code-ka Fasalka'
                  : 'Broadcast Live Classroom QR Code'}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
                {lang === 'so'
                  ? 'Dooro fasalka iyo taariikhda, kadibna guji "Daar QR Code-ka Shaashadda". Arday kasta telefoonkiisa ayuu ka scan-garaynayaa, magaciisa ayuu raadinayaa, hal mar oo keliya ayaana telefoonkiisa looga ogol yahay inuu "Waan Joogaa" dhaho.'
                  : 'Select a class and date, then click "Display Class QR Code". Students scan the screen QR from their phones, search their name, and mark themselves Present once per device.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Left: Large Classroom Screen QR Card */}
              <div className="lg:col-span-5 glass-card rounded-[26px] p-6 flex flex-col items-center text-center justify-between space-y-4">
                <div className="w-full flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{lang === 'so' ? 'Waa Furan Yahay' : 'Live Active'}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setProjectorOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/85 dark:bg-slate-800 border border-white dark:border-white/10 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-white shadow-xs"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>{lang === 'so' ? 'Shaashad Weyn' : 'Projector View'}</span>
                  </button>
                </div>

                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {liveSession.className}
                  </h3>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {liveSession.date} · {liveSession.statusToMark === 'Late' ? tr('late') : tr('present')}
                  </p>
                </div>

                {/* High-contrast white QR container */}
                <div className="p-4 rounded-3xl bg-white shadow-xl border border-slate-200/80">
                  {qrImageUrl ? (
                    <img
                      src={qrImageUrl}
                      alt="Classroom Attendance QR"
                      className="w-60 h-60 sm:w-64 sm:h-64 object-contain"
                    />
                  ) : (
                    <div className="w-60 h-60 flex items-center justify-center text-xs text-slate-400">
                      {tr('loading')}
                    </div>
                  )}
                </div>

                <div className="w-full space-y-2.5">
                  <div className="flex items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <ShieldCheck className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span>
                      {lang === 'so'
                        ? 'Hal telefoon = Hal arday oo keliya (Anti-Proxy Lock)'
                        : '1 Device = 1 Student Lock Enabled'}
                    </span>
                  </div>

                  <div className="flex items-center justify-center gap-2">
                    <div className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-xs font-bold tracking-widest text-slate-800 dark:text-slate-200">
                      {lang === 'so' ? 'Koodhka:' : 'Code:'} {liveSession.shortCode}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyCheckinLink()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/85 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-white"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{lang === 'so' ? 'La Koobiyeeyay' : 'Copied'}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>{lang === 'so' ? 'Koobi Linkiga' : 'Copy Link'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Right: Live Check-in Roster & Progress */}
              <div className="lg:col-span-7 glass-card rounded-[26px] p-5 sm:p-6 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white flex items-center justify-center">
                        <Users className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                          {lang === 'so' ? 'Ardayda Hadda Is-Xaadirisay' : 'Live Student Check-ins'}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {lang === 'so'
                            ? 'Liisku si toos ah ayuu u cusboonaadaa markii ardaygu dhaho "Waan Joogaa"'
                            : 'Updates automatically as students submit from their phones'}
                        </p>
                      </div>
                    </div>

                    <div className="text-right font-mono font-bold text-lg text-indigo-700 dark:text-indigo-300 tabular-nums">
                      {liveSession.checkedInCount} / {liveSession.totalStudents}
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-3 rounded-full bg-white/75 dark:bg-slate-800 overflow-hidden border border-white dark:border-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-500 transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto max-h-80 rounded-2xl border border-slate-200/75 dark:border-slate-800 bg-white/65 dark:bg-slate-900/60 divide-y divide-slate-200/60 dark:divide-slate-800">
                  {liveSession.checkins.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                      {lang === 'so'
                        ? 'Weli arday ma scan-gareynin QR-ka. Ardaydu ha sawiraan QR-ka shaashadda.'
                        : 'Waiting for students to scan the QR code and check in...'}
                    </div>
                  ) : (
                    liveSession.checkins.map((item) => (
                      <div
                        key={item.studentId}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                              {item.fullName}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                              {item.studentCode}
                            </div>
                          </div>
                        </div>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                          {new Date(item.checkedInAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Fullscreen Projector Modal */}
          <Modal
            open={projectorOpen && Boolean(liveSession)}
            onClose={() => setProjectorOpen(false)}
            title={
              liveSession
                ? `${liveSession.className} — ${liveSession.date}`
                : 'Classroom QR'
            }
            maxWidthClass="max-w-2xl"
          >
            {liveSession && (
              <div className="flex flex-col items-center text-center space-y-4 py-2">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {lang === 'so'
                    ? 'Ku sawir kamaradda telefoonkaaga, raadi magacaaga, ka dibna guji "Waan Joogaa"'
                    : 'Scan with your phone camera, search your name, and confirm attendance'}
                </p>
                <div className="p-5 rounded-3xl bg-white border-2 border-slate-200 shadow-lg">
                  {qrImageUrl && (
                    <img
                      src={qrImageUrl}
                      alt="Projector Attendance QR"
                      className="w-72 h-72 sm:w-80 sm:h-80 object-contain"
                    />
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <span className="px-4 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-mono text-sm font-bold tracking-widest">
                    CODE: {liveSession.shortCode}
                  </span>
                  <span className="px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-mono text-sm font-bold tabular-nums">
                    {liveSession.checkedInCount} / {liveSession.totalStudents} {tr('present')}
                  </span>
                </div>
              </div>
            )}
          </Modal>
        </div>
      ) : (
        /* Secondary Mode: Staff ID Card Camera / Barcode Scanner */
        <div className="space-y-4">
          <div className="glass-card rounded-2xl p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {tr('selectDate')}
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {tr('selectClass')}
                </label>
                <select
                  value={classScope}
                  onChange={(e) => setClassScope(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  <option value="">{tr('scanAutoDetectClass')}</option>
                  {classes.map((cls) => (
                    <option key={cls._id} value={cls._id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {tr('scanStatusLabel')}
                </label>
                <div className="flex rounded-xl border border-slate-300 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800">
                  {(['Present', 'Late', 'Excused'] as AttendanceStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setScanStatus(st)}
                      className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        scanStatus === st
                          ? st === 'Present'
                            ? 'bg-emerald-600 text-white'
                            : st === 'Late'
                            ? 'bg-amber-600 text-white'
                            : 'bg-slate-700 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {st === 'Present' ? tr('present') : st === 'Late' ? tr('late') : tr('excused')}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 self-start lg:self-end whitespace-nowrap"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
              <span>{tr('scanSoundToggle')}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="glass-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  <div>
                    <h3 className="font-display font-semibold text-sm">
                      {tr('cameraQrScannerTitle')}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {tr('cameraQrScannerDesc')}
                    </p>
                  </div>
                </div>

                {cameraActive ? (
                  <button
                    type="button"
                    onClick={() => void stopCamera()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium whitespace-nowrap"
                  >
                    <CameraOff className="w-4 h-4" />
                    <span>{tr('stopCameraBtn')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    disabled={cameraStarting}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium whitespace-nowrap disabled:opacity-60"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{cameraStarting ? tr('loading') : tr('startCameraBtn')}</span>
                  </button>
                )}
              </div>

              {cameraError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {cameraError}
                </div>
              )}

              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/50 overflow-hidden min-h-[220px] flex flex-col items-center justify-center p-2">
                <div id={qrRegionId} className="w-full max-w-[300px]" />
                {!cameraActive && !cameraStarting && (
                  <div className="text-center space-y-2 py-6 px-4">
                    <QrCode className="w-10 h-10 mx-auto text-slate-400" />
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {tr('cameraStandbyHint')}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitScannedCode(manualCode, false);
                }}
                className="glass-card rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <Keyboard className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  <div>
                    <h3 className="font-display font-semibold text-sm">
                      {tr('barcodeOrManualTitle')}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {tr('barcodeOrManualDesc')}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    ref={manualInputRef}
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder={tr('scanStudentIdPlaceholder')}
                    className="flex-1 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
                  />
                  <button
                    type="submit"
                    disabled={submitting || !manualCode.trim()}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium whitespace-nowrap disabled:opacity-50"
                  >
                    {submitting ? tr('loading') : tr('scanCheckInBtn')}
                  </button>
                </div>
              </form>

              {scanError && (
                <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl p-4 flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div className="text-sm text-rose-700 dark:text-rose-300 font-medium">{scanError}</div>
                </div>
              )}

              {lastResult && (
                <div className="glass-card rounded-2xl p-4 flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                      {lastResult.student.fullName} ({lastResult.student.studentId})
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {lastResult.student.className} ·{' '}
                      {lastResult.alreadyMarked ? tr('scanAlreadyMarked') : lastResult.status}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
