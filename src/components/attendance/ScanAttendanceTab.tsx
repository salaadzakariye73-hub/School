import React, { useCallback, useEffect, useRef, useState } from 'react';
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
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { apiRequest } from '../../utils/api';
import type { AttendanceStatus, Classroom } from '../../types';

interface ScanAttendanceTabProps {
  classes: Classroom[];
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

interface ScanSummaryResponse {
  date: string;
  totals: {
    present: number;
    late: number;
    absent: number;
    excused: number;
    checkedIn: number;
  };
  classProgress: Array<{
    classId: string;
    className: string;
    total: number;
    present: number;
    late: number;
    absent: number;
    excused: number;
  }>;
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
  const { tr } = useTheme();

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
  const [summary, setSummary] = useState<ScanSummaryResponse | null>(null);

  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const qrRegionId = 'dugsiga-qr-reader';
  const scannerInstanceRef = useRef<Html5Qrcode | null>(null);
  const lastDecodedRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const processingScanRef = useRef(false);

  const loadSummary = useCallback(async () => {
    if (!date) return;
    try {
      const params = new URLSearchParams({ date });
      if (classScope) params.set('classId', classScope);
      const data = await apiRequest<ScanSummaryResponse>(
        `/api/attendance/scan-summary?${params.toString()}`
      );
      setSummary(data);
    } catch {
      // Summary error is non-fatal
    }
  }, [date, classScope]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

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

        void loadSummary();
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
    [date, scanStatus, classScope, soundEnabled, loadSummary]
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
      setCameraError(
        err instanceof Error
          ? err.message
          : tr('cameraPermissionError')
      );
    } finally {
      setCameraStarting(false);
    }
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitScannedCode(manualCode, false);
  };

  const initials = (name: string) =>
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('');

  return (
    <div className="space-y-4">
      {/* Controls Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {tr('selectDate')}
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {tr('selectClass')}
            </label>
            <select
              value={classScope}
              onChange={(e) => setClassScope(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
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
            <div className="flex rounded-lg border border-slate-300 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800">
              {(['Present', 'Late', 'Excused'] as AttendanceStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setScanStatus(st)}
                  className={`flex-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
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
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 self-start lg:self-end whitespace-nowrap"
        >
          {soundEnabled ? (
            <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <VolumeX className="w-4 h-4 text-slate-400" />
          )}
          <span>{tr('scanSoundToggle')}</span>
        </button>
      </div>

      {/* Scanner Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Camera Scanner */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#0F294A] dark:text-blue-400" />
              <div>
                <h3 className="font-display font-semibold text-sm">{tr('cameraQrScannerTitle')}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tr('cameraQrScannerDesc')}
                </p>
              </div>
            </div>

            {cameraActive ? (
              <button
                type="button"
                onClick={() => void stopCamera()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium whitespace-nowrap"
              >
                <CameraOff className="w-4 h-4" />
                <span>{tr('stopCameraBtn')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startCamera()}
                disabled={cameraStarting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-600 text-white text-xs font-medium whitespace-nowrap disabled:opacity-60"
              >
                <Camera className="w-4 h-4" />
                <span>{cameraStarting ? tr('loading') : tr('startCameraBtn')}</span>
              </button>
            )}
          </div>

          {cameraError && (
            <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
              {cameraError}
            </div>
          )}

          <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/50 overflow-hidden min-h-[240px] flex flex-col items-center justify-center p-2">
            <div id={qrRegionId} className="w-full max-w-[320px]" />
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

        {/* Handheld / Manual ID Scanner + Live Result */}
        <div className="space-y-4">
          <form
            onSubmit={handleManualSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
          >
            <div className="flex items-center gap-2">
              <Keyboard className="w-5 h-5 text-[#0F294A] dark:text-blue-400" />
              <div>
                <h3 className="font-display font-semibold text-sm">{tr('barcodeOrManualTitle')}</h3>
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
                autoFocus
                className="flex-1 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
              />
              <button
                type="submit"
                disabled={submitting || !manualCode.trim()}
                className="px-4 py-2.5 rounded-lg bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-600 text-white text-sm font-medium whitespace-nowrap disabled:opacity-50"
              >
                {submitting ? tr('loading') : tr('scanCheckInBtn')}
              </button>
            </div>
          </form>

          {/* Latest Scan Result Card */}
          {scanError && (
            <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div className="text-sm text-red-700 dark:text-red-300 font-medium">{scanError}</div>
            </div>
          )}

          {lastResult && (
            <div
              className={`rounded-xl border p-4 flex items-center gap-4 ${
                lastResult.alreadyMarked
                  ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800'
                  : 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800'
              }`}
            >
              {lastResult.student.photoUrl ? (
                <img
                  src={lastResult.student.photoUrl}
                  alt={lastResult.student.fullName}
                  className="w-14 h-14 rounded-lg object-cover border border-slate-300 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 flex items-center justify-center font-display font-bold text-base text-[#0F294A] dark:text-blue-300 shrink-0">
                  {initials(lastResult.student.fullName)}
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 ${
                      lastResult.alreadyMarked
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  />
                  <span className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                    {lastResult.student.fullName}
                  </span>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                      lastResult.alreadyMarked
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    }`}
                  >
                    {lastResult.alreadyMarked ? tr('scanAlreadyMarked') : lastResult.status}
                  </span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 font-mono">
                  {lastResult.student.studentId} · {lastResult.student.className}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {tr('present')}: {lastResult.classSummary.present} · {tr('late')}:{' '}
                  {lastResult.classSummary.late} · {tr('absent')}: {lastResult.classSummary.absent} /{' '}
                  {lastResult.classSummary.total}
                </div>
              </div>
            </div>
          )}

          {/* Today's Live Scan Summary */}
          {summary && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {tr('scanTodayProgressTitle')} ({summary.date})
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30">
                  <div className="text-[11px] text-slate-500">{tr('present')}</div>
                  <div className="font-mono font-bold text-base text-emerald-700 dark:text-emerald-400">
                    {summary.totals.present}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30">
                  <div className="text-[11px] text-slate-500">{tr('late')}</div>
                  <div className="font-mono font-bold text-base text-amber-600 dark:text-amber-400">
                    {summary.totals.late}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-red-50 dark:bg-red-950/30">
                  <div className="text-[11px] text-slate-500">{tr('absent')}</div>
                  <div className="font-mono font-bold text-base text-red-600 dark:text-red-400">
                    {summary.totals.absent}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800">
                  <div className="text-[11px] text-slate-500">{tr('excused')}</div>
                  <div className="font-mono font-bold text-base text-slate-700 dark:text-slate-200">
                    {summary.totals.excused}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Session Scan History Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm">
            {tr('scanRecentHistoryTitle')} ({sessionHistory.length})
          </h3>
          {sessionHistory.length > 0 && (
            <button
              type="button"
              onClick={() => setSessionHistory([])}
              className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"
            >
              {tr('clearLogBtn')}
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-4 py-2.5 font-semibold">{tr('scanTimeCol')}</th>
                <th className="px-4 py-2.5 font-semibold">{tr('studentId')}</th>
                <th className="px-4 py-2.5 font-semibold">{tr('fullName')}</th>
                <th className="px-4 py-2.5 font-semibold">{tr('classLabel')}</th>
                <th className="px-4 py-2.5 font-semibold">{tr('status')}</th>
                <th className="px-4 py-2.5 font-semibold text-right">{tr('present')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {sessionHistory.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    {tr('scanNoScansYet')}
                  </td>
                </tr>
              ) : (
                sessionHistory.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono text-xs tabular-nums">{item.time}</td>
                    <td className="px-4 py-2.5 font-mono text-xs tabular-nums">
                      {item.studentCode}
                    </td>
                    <td className="px-4 py-2.5 font-medium">{item.fullName}</td>
                    <td className="px-4 py-2.5">{item.className}</td>
                    <td className="px-4 py-2.5 text-xs font-semibold">
                      <span
                        className={
                          item.alreadyMarked
                            ? 'text-amber-600 dark:text-amber-400'
                            : item.status === 'Present'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : item.status === 'Late'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-600 dark:text-slate-300'
                        }
                      >
                        {item.alreadyMarked
                          ? `${item.status} (${tr('scanAlreadyMarked')})`
                          : item.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                      {item.classSummary.present + item.classSummary.late} / {item.classSummary.total}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
