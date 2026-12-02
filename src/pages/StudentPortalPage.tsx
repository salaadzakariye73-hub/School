import { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  FileSpreadsheet,
  Wallet,
  Megaphone,
  Printer,
  QrCode,
  Camera,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { apiRequest } from '../utils/api';
import { formatMoney } from '../utils/export';
import { SchoolCrest } from '../components/ui/SchoolCrest';
import { Modal } from '../components/ui/Modal';
import { StudentCheckinPage } from './StudentCheckinPage';
import type { FeePayment, StudentPortalOverview } from '../types';

export type StudentPortalSection =
  | 'dashboard'
  | 'myProfile'
  | 'myAttendance'
  | 'myResults'
  | 'myFees';

export function StudentPortalPage({ section }: { section: StudentPortalSection }) {
  const { lang, tr } = useTheme();
  const [data, setData] = useState<StudentPortalOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<FeePayment | null>(null);
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [scannedToken, setScannedToken] = useState<string | null>(null);
  const [manualShortCode, setManualShortCode] = useState('');
  const [camActive, setCamActive] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const camRef = useRef<Html5Qrcode | null>(null);

  const loadOverview = useCallback(() => {
    setLoading(true);
    setError(null);
    apiRequest<StudentPortalOverview>('/api/student-portal/overview')
      .then((res) => setData(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load student portal.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const stopStudentCam = useCallback(async () => {
    const inst = camRef.current;
    camRef.current = null;
    setCamActive(false);
    if (inst) {
      try {
        if (inst.isScanning) await inst.stop();
      } catch {
        // ignore
      }
      try {
        inst.clear();
      } catch {
        // ignore
      }
    }
  }, []);

  const extractTokenFromQrText = (raw: string): string => {
    const trimmed = raw.trim();
    try {
      const url = new URL(trimmed);
      const token = url.searchParams.get('checkin');
      if (token) return token;
    } catch {
      // Not a URL, might be raw token or shortCode
    }
    return trimmed;
  };

  const startStudentCam = async () => {
    if (camActive) return;
    setCamError(null);
    try {
      const scanner = new Html5Qrcode('student-portal-qr-reader');
      camRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 210, height: 210 }, aspectRatio: 1.0 },
        (decodedText) => {
          const token = extractTokenFromQrText(decodedText);
          if (token) {
            void stopStudentCam();
            setScannedToken(token);
          }
        },
        () => undefined
      );
      setCamActive(true);
    } catch (err) {
      camRef.current = null;
      setCamActive(false);
      setCamError(err instanceof Error ? err.message : tr('cameraPermissionError'));
    }
  };

  const closeScanModal = () => {
    void stopStudentCam();
    setScanModalOpen(false);
    setScannedToken(null);
    setManualShortCode('');
    setCamError(null);
  };

  useEffect(() => {
    return () => {
      void stopStudentCam();
    };
  }, [stopStudentCam]);

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        {tr('loading')}
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
        {error || tr('noData')}
      </div>
    );
  }

  const {
    student,
    classroom,
    settings,
    attendanceSummary,
    attendanceRecords,
    reportCards,
    examSchedules = [],
    feeSummary,
    announcements,
  } = data;
  const symbol = settings.currencySymbol || '$';
  const code = settings.currencyCode || 'USD';
  const latestExam = reportCards[reportCards.length - 1] || null;
  const classTeacher =
    classroom?.classTeacherId && typeof classroom.classTeacherId === 'object'
      ? classroom.classTeacherId
      : null;

  const scanModalElement = (
    <Modal
      open={scanModalOpen}
      onClose={closeScanModal}
      title={lang === 'so' ? 'Sawir QR Code-ka Fasalka' : 'Scan Classroom Attendance QR'}
      maxWidthClass="max-w-lg"
    >
      {scannedToken ? (
        <StudentCheckinPage
          embedded
          tokenOrCode={scannedToken}
          onCheckedInSuccess={() => {
            loadOverview();
          }}
        />
      ) : (
        <div className="space-y-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {lang === 'so'
                  ? 'Ku sawir QR code-ka shaashadda macallinka:'
                  : "Scan the QR code on the teacher's screen:"}
              </span>
              {!camActive && (
                <button
                  type="button"
                  onClick={() => void startStudentCam()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs font-semibold"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{tr('startCameraBtn')}</span>
                </button>
              )}
            </div>

            {camError && (
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                {camError}
              </div>
            )}

            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/50 p-3 min-h-[180px] flex flex-col items-center justify-center">
              <div id="student-portal-qr-reader" className="w-full max-w-[260px]" />
              {!camActive && (
                <div className="text-center text-xs text-slate-500 py-4">
                  <QrCode className="w-8 h-8 mx-auto mb-2 text-indigo-500" />
                  {lang === 'so'
                    ? 'Guji "Fur Kamaradda" si aad u scan-gareyso QR-ka.'
                    : 'Click "Start Camera" to scan the screen QR.'}
                </div>
              )}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (manualShortCode.trim()) {
                void stopStudentCam();
                setScannedToken(manualShortCode.trim());
              }
            }}
            className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2"
          >
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {lang === 'so'
                ? 'Ama geli Koodhka Gaaban ee Shaashadda (tusaale: K7M9P2):'
                : 'Or enter the 6-character Session Code from the screen:'}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualShortCode}
                onChange={(e) => setManualShortCode(e.target.value.toUpperCase())}
                placeholder="K7M9P2"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono uppercase"
              />
              <button
                type="submit"
                disabled={!manualShortCode.trim()}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {lang === 'so' ? 'Fur' : 'Open'}
              </button>
            </div>
          </form>
        </div>
      )}
    </Modal>
  );

  if (section === 'dashboard') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 glass-card rounded-2xl p-4">
          <div>
            <div className="font-display font-bold text-sm text-slate-900 dark:text-white">
              {lang === 'so' ? 'Xaadirinta QR-ka Fasalka' : 'Classroom QR Check-in'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'so'
                ? 'Scan-garee QR-ka uu macallinku shaashadda ka daaray si aad isku xaadiriso'
                : 'Scan the QR displayed on your teacher screen to mark attendance'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setScanModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-xs sm:text-sm font-semibold shadow-md shadow-indigo-500/25"
          >
            <QrCode className="w-4 h-4" />
            <span>{lang === 'so' ? 'Scan QR-ka Fasalka' : 'Scan Class QR'}</span>
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {tr('classLabel')}
              </div>
              <div className="mt-1.5 font-display text-xl font-bold text-slate-900 dark:text-white">
                {classroom?.name || '-'}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono">{student.studentId}</div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[#0F294A] dark:text-blue-400">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {tr('attendanceRate')}
              </div>
              <div className="mt-1.5 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {attendanceSummary.rate}%
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {attendanceSummary.Present}/{attendanceSummary.total} {tr('present')}
              </div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[#0F294A] dark:text-blue-400">
              <ClipboardCheck className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {tr('navExams')}
              </div>
              <div className="mt-1.5 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {latestExam ? `${latestExam.summary.percentage}% (${latestExam.summary.grade})` : '-'}
              </div>
              <div className="mt-1 text-xs text-slate-500 truncate">
                {latestExam ? latestExam.examName : tr('noData')}
              </div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[#0F294A] dark:text-blue-400">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {tr('remainingBalance')}
              </div>
              <div className="mt-1.5 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {formatMoney(feeSummary.remainingBalance, symbol, code)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {feeSummary.feeStatus === 'Paid'
                  ? tr('paid')
                  : feeSummary.feeStatus === 'Partial'
                  ? tr('partial')
                  : tr('unpaid')}
              </div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[#0F294A] dark:text-blue-400">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* School Announcements */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Megaphone className="w-4 h-4 text-[#0F294A] dark:text-blue-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {tr('announcementsTitle')}
            </h2>
          </div>

          {announcements.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{tr('noAnnouncements')}</p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {announcements.map((ann) => (
                <div key={ann._id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900 dark:text-white">
                      {ann.title}
                    </span>
                    {ann.category && (
                      <span className="text-[11px] font-mono uppercase text-[#0F294A] dark:text-blue-400">
                        [{ann.category}{ann.eventDate ? ` · ${ann.eventDate}` : ''}]
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">
                    {ann.content}
                  </p>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {ann.authorName} · {ann.createdAt.slice(0, 10)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Class Homework */}
        {data.homework && data.homework.length > 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3">
              {tr('homeworkTitle')}
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.homework.slice(0, 5).map((hw) => (
                <div key={hw._id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-slate-900 dark:text-white">
                      {hw.subject} — {hw.title}
                    </div>
                    {hw.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{hw.description}</p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {tr('dueDate')}: {hw.dueDate}
                    </div>
                    <div className="text-xs font-medium text-[#0F294A] dark:text-blue-400">
                      {hw.status === 'Reviewed'
                        ? tr('hwReviewed')
                        : hw.status === 'Completed'
                        ? tr('hwCompleted')
                        : tr('hwAssigned')}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {/* Upcoming Class Examination Timetable Preview */}
        {examSchedules.length > 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <CalendarClock className="w-4 h-4 text-[#0F294A] dark:text-blue-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {tr('myExamTimetableTitle')}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2 font-semibold">{tr('examName')}</th>
                    <th className="px-3 py-2 font-semibold">{tr('examDateCol')}</th>
                    <th className="px-3 py-2 font-semibold">{tr('dayOfWeek')}</th>
                    <th className="px-3 py-2 font-semibold">{tr('subject')}</th>
                    <th className="px-3 py-2 font-semibold">{tr('startTime')} - {tr('endTime')}</th>
                    <th className="px-3 py-2 font-semibold">{tr('examRoomCol')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {examSchedules.slice(0, 8).map((sc) => {
                    const exName =
                      typeof sc.examinationId === 'object' ? sc.examinationId.name : '-';
                    return (
                      <tr key={sc._id}>
                        <td className="px-3 py-2 font-medium">{exName}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{sc.examDate}</td>
                        <td className="px-3 py-2">{sc.dayOfWeek}</td>
                        <td className="px-3 py-2 font-semibold">{sc.subject}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">
                          {sc.startTime} - {sc.endTime}
                        </td>
                        <td className="px-3 py-2">{sc.room}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {scanModalElement}
      </div>
    );
  }

  if (section === 'myProfile') {
    return (
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-3">
            {tr('studentProfile')}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div>
              <div className="text-xs text-slate-500">{tr('studentId')}</div>
              <div className="font-mono font-semibold mt-0.5">{student.studentId}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{tr('fullName')}</div>
              <div className="font-semibold mt-0.5">{student.fullName}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{tr('gender')}</div>
              <div className="mt-0.5">{student.gender === 'Male' ? tr('male') : tr('female')}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{tr('dateOfBirth')}</div>
              <div className="font-mono mt-0.5">{student.dateOfBirth}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{tr('academicYear')}</div>
              <div className="font-mono mt-0.5">{student.academicYear}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{tr('admissionDate')}</div>
              <div className="font-mono mt-0.5">{student.admissionDate}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{tr('parentName')}</div>
              <div className="mt-0.5">{student.parentName}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{tr('parentPhone')}</div>
              <div className="font-mono mt-0.5">{student.parentPhone}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{tr('status')}</div>
              <div className="mt-0.5 font-medium text-emerald-700 dark:text-emerald-400">
                {student.status}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-3">
            {tr('navClasses')}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-xs text-slate-500">{tr('className')}</div>
              <div className="font-semibold mt-0.5">{classroom?.name || '-'}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{tr('classTeacher')}</div>
              <div className="mt-0.5">
                {classTeacher ? `${classTeacher.fullName} (${classTeacher.phone})` : tr('unassigned')}
              </div>
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 mb-2">{tr('subjects')}</div>
            {classroom && classroom.subjects.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {classroom.subjects.map((sub) => (
                  <div
                    key={sub}
                    className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium"
                  >
                    {sub}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">{tr('noData')}</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'myAttendance') {
    return (
      <div className="space-y-4">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setScanModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-xs sm:text-sm font-semibold shadow-md shadow-indigo-500/25"
          >
            <QrCode className="w-4 h-4" />
            <span>{lang === 'so' ? 'Scan QR-ka Fasalka' : 'Scan Class QR'}</span>
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">{tr('present')}</div>
            <div className="font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {attendanceSummary.Present}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">{tr('absent')}</div>
            <div className="font-mono text-xl font-bold tabular-nums text-red-600 dark:text-red-400">
              {attendanceSummary.Absent}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">{tr('late')}</div>
            <div className="font-mono text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
              {attendanceSummary.Late}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">{tr('excused')}</div>
            <div className="font-mono text-xl font-bold tabular-nums">{attendanceSummary.Excused}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">{tr('attendanceRate')}</div>
            <div className="font-mono text-xl font-bold tabular-nums text-[#0F294A] dark:text-blue-400">
              {attendanceSummary.rate}%
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3 font-semibold">{tr('selectDate')}</th>
                  <th className="px-4 py-3 font-semibold">{tr('status')}</th>
                  <th className="px-4 py-3 font-semibold">{tr('note')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {attendanceRecords.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center text-slate-500">
                      {tr('noData')}
                    </td>
                  </tr>
                ) : (
                  attendanceRecords.map((rec) => (
                    <tr key={rec.date} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-mono text-xs tabular-nums">{rec.date}</td>
                      <td className="px-4 py-2.5 font-medium">
                        {rec.status === 'Present'
                          ? tr('present')
                          : rec.status === 'Absent'
                          ? tr('absent')
                          : rec.status === 'Late'
                          ? tr('late')
                          : tr('excused')}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500">{rec.note || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
        {scanModalElement}
      </div>
    );
  }

  if (section === 'myResults') {
    return (
      <div className="space-y-6">
        {/* Student Examination Timetable */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#0F294A] dark:text-blue-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {tr('myExamTimetableTitle')}
              </h2>
            </div>
            {examSchedules.length > 0 && (
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-medium no-print"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{tr('printExamTimetableBtn')}</span>
              </button>
            )}
          </div>

          {examSchedules.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{tr('noData')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border border-slate-200 dark:border-slate-800">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2 font-semibold">{tr('examName')}</th>
                    <th className="px-3 py-2 font-semibold">{tr('examDateCol')}</th>
                    <th className="px-3 py-2 font-semibold">{tr('dayOfWeek')}</th>
                    <th className="px-3 py-2 font-semibold">{tr('subject')}</th>
                    <th className="px-3 py-2 font-semibold">{tr('startTime')} - {tr('endTime')}</th>
                    <th className="px-3 py-2 font-semibold">{tr('durationCol')}</th>
                    <th className="px-3 py-2 font-semibold">{tr('examRoomCol')}</th>
                    <th className="px-3 py-2 font-semibold">{tr('invigilatorCol')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {examSchedules.map((sc) => {
                    const exName =
                      typeof sc.examinationId === 'object' ? sc.examinationId.name : '-';
                    const invName =
                      typeof sc.invigilatorId === 'object' ? sc.invigilatorId.fullName : '-';
                    const h = Math.floor(sc.durationMinutes / 60);
                    const m = sc.durationMinutes % 60;
                    const durLabel = h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
                    return (
                      <tr key={sc._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-medium">{exName}</td>
                        <td className="px-3 py-2 font-mono text-xs tabular-nums">{sc.examDate}</td>
                        <td className="px-3 py-2 text-xs">{sc.dayOfWeek}</td>
                        <td className="px-3 py-2 font-semibold">{sc.subject}</td>
                        <td className="px-3 py-2 font-mono text-xs tabular-nums">
                          {sc.startTime} - {sc.endTime}
                        </td>
                        <td className="px-3 py-2 font-mono text-xs tabular-nums">{durLabel}</td>
                        <td className="px-3 py-2">{sc.room}</td>
                        <td className="px-3 py-2 text-xs">{invName}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {reportCards.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500">
            {tr('noData')}
          </div>
        ) : (
          reportCards.map((card) => (
            <div
              key={card.examName}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5 print-container"
            >
              <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  <SchoolCrest className="w-10 h-10" />
                  <div>
                    <div className="font-display font-bold text-base">{settings.schoolName}</div>
                    <div className="text-xs text-slate-500">
                      {tr('reportCard')} — {card.examName}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-medium no-print"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{tr('printReportCard')}</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border border-slate-200 dark:border-slate-800">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-3 py-2 font-semibold">{tr('subject')}</th>
                      <th className="px-3 py-2 font-semibold text-right">{tr('score')}</th>
                      <th className="px-3 py-2 font-semibold text-right">{tr('maxMarks')}</th>
                      <th className="px-3 py-2 font-semibold text-right">{tr('percentage')}</th>
                      <th className="px-3 py-2 font-semibold text-right">{tr('grade')}</th>
                      <th className="px-3 py-2 font-semibold">{tr('remark')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {card.subjects.map((sub) => (
                      <tr key={sub.subject}>
                        <td className="px-3 py-2 font-medium">{sub.subject}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{sub.score}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{sub.maxMarks}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {sub.percentage}%
                        </td>
                        <td className="px-3 py-2 text-right font-bold">{sub.grade}</td>
                        <td className="px-3 py-2 text-xs">
                          {lang === 'so' ? sub.remarkSo : sub.remarkEn}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800/60 p-4 rounded-lg text-sm">
                <div>
                  <div className="text-xs text-slate-500">{tr('totalMarks')}</div>
                  <div className="font-mono font-bold tabular-nums">
                    {card.summary.totalScore}/{card.summary.totalPossible}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">{tr('average')}</div>
                  <div className="font-mono font-bold tabular-nums">{card.summary.average}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">{tr('percentage')}</div>
                  <div className="font-mono font-bold tabular-nums">{card.summary.percentage}%</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">{tr('grade')}</div>
                  <div className="font-bold">
                    {card.summary.grade} (
                    {lang === 'so' ? card.summary.remarkSo : card.summary.remarkEn})
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    );
  }

  // myFees
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 no-print">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">{tr('totalFee')}</div>
          <div className="mt-1 font-display text-xl font-bold tabular-nums">
            {formatMoney(feeSummary.totalFee, symbol, code)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">{tr('paidAmount')}</div>
          <div className="mt-1 font-display text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatMoney(feeSummary.paidAmount, symbol, code)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">{tr('remainingBalance')}</div>
          <div className="mt-1 font-display text-xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
            {formatMoney(feeSummary.remainingBalance, symbol, code)}
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden no-print">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3 font-semibold">{tr('receiptNumber')}</th>
                <th className="px-4 py-3 font-semibold">{tr('paymentDate')}</th>
                <th className="px-4 py-3 font-semibold">{tr('paymentMethod')}</th>
                <th className="px-4 py-3 font-semibold text-right">{tr('paymentAmount')}</th>
                <th className="px-4 py-3 font-semibold text-right">{tr('printReceipt')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {feeSummary.payments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    {tr('noData')}
                  </td>
                </tr>
              ) : (
                feeSummary.payments.map((pay) => (
                  <tr key={pay._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono text-xs tabular-nums">{pay.receiptNumber}</td>
                    <td className="px-4 py-2.5 font-mono text-xs tabular-nums">{pay.paymentDate}</td>
                    <td className="px-4 py-2.5">{pay.paymentMethod}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                      {formatMoney(pay.amount, symbol, code)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedReceipt(pay)}
                        className="p-1.5 rounded-md text-slate-600 hover:text-[#0F294A] hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800"
                        title={tr('printReceipt')}
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={Boolean(selectedReceipt)}
        onClose={() => setSelectedReceipt(null)}
        title={tr('paymentReceipt')}
        maxWidthClass="max-w-md"
      >
        {selectedReceipt && (
          <div className="space-y-4 print-container">
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-3">
                <SchoolCrest className="w-9 h-9" />
                <div>
                  <div className="font-display font-bold text-sm">{settings.schoolName}</div>
                  <div className="text-xs text-slate-500">{tr('paymentReceipt')}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-medium no-print"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{tr('print')}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-xs text-slate-500">{tr('receiptNumber')}</div>
                <div className="font-mono font-semibold">{selectedReceipt.receiptNumber}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{tr('paymentDate')}</div>
                <div className="font-mono">{selectedReceipt.paymentDate}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{tr('fullName')}</div>
                <div className="font-semibold">{student.fullName}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{tr('paymentMethod')}</div>
                <div>{selectedReceipt.paymentMethod}</div>
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 flex items-center justify-between">
              <span className="text-sm">{tr('paymentAmount')}</span>
              <span className="font-mono text-lg font-bold tabular-nums">
                {formatMoney(selectedReceipt.amount, symbol, code)}
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
