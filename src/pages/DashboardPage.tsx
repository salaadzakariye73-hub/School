import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  GraduationCap,
  Users,
  BookOpen,
  ClipboardCheck,
  Wallet,
  AlertCircle,
  TrendingDown,
  Scale,
  Megaphone,
  Plus,
  Trash2,
  RefreshCw,
  FileSpreadsheet,
  CalendarDays,
  Printer,
  ArrowUpRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { apiRequest } from '../utils/api';
import { formatMoney } from '../utils/export';
import { Modal } from '../components/ui/Modal';
import type { NavTabId } from '../components/layout/AppShell';
import type {
  Announcement,
  AnnouncementCategory,
  AnnouncementTarget,
  Classroom,
  DashboardStats,
} from '../types';

interface DashboardPageProps {
  onNavigate?: (tab: NavTabId) => void;
}

interface WavePoint {
  label: string;
  subLabel: string;
  value: number;
  detail: string;
}

function buildSmoothWavePath(points: Array<{ x: number; y: number }>) {
  if (points.length === 0) return { linePath: '', areaPath: '' };
  if (points.length === 1) {
    const p = points[0];
    return {
      linePath: `M ${p.x} ${p.y}`,
      areaPath: `M ${p.x} 165 L ${p.x} ${p.y} Z`,
    };
  }

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const ctrlX = ((curr.x + next.x) / 2).toFixed(1);
    d += ` C ${ctrlX} ${curr.y.toFixed(1)}, ${ctrlX} ${next.y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`;
  }

  const last = points[points.length - 1];
  const first = points[0];
  const area = `${d} L ${last.x.toFixed(1)} 165 L ${first.x.toFixed(1)} 165 Z`;
  return { linePath: d, areaPath: area };
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { user, settings } = useAuth();
  const { tr, lang } = useTheme();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeWaveIndex, setActiveWaveIndex] = useState<number | null>(null);

  // Admin announcement modal
  const [annOpen, setAnnOpen] = useState(false);
  const [annForm, setAnnForm] = useState({
    title: '',
    content: '',
    category: 'Notice' as AnnouncementCategory,
    targetRole: 'all' as AnnouncementTarget,
    targetClassId: '',
    eventDate: '',
  });
  const [postingAnn, setPostingAnn] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashData, annData, classData] = await Promise.all([
        apiRequest<DashboardStats>('/api/dashboard'),
        apiRequest<Announcement[]>('/api/announcements'),
        user?.role === 'admin'
          ? apiRequest<Classroom[]>('/api/classes')
          : Promise.resolve([] as Classroom[]),
      ]);
      setStats(dashData);
      setAnnouncements(annData);
      setClasses(classData);
      setActiveWaveIndex(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setPostingAnn(true);
    try {
      await apiRequest('/api/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: annForm.title,
          content: annForm.content,
          category: annForm.category,
          targetRole: annForm.targetRole,
          targetClassId: annForm.targetRole === 'class' ? annForm.targetClassId : null,
          eventDate: annForm.eventDate,
        }),
      });
      setAnnOpen(false);
      setAnnForm({
        title: '',
        content: '',
        category: 'Notice',
        targetRole: 'all',
        targetClassId: classes[0]?._id || '',
        eventDate: '',
      });
      const annData = await apiRequest<Announcement[]>('/api/announcements');
      setAnnouncements(annData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post announcement.');
    } finally {
      setPostingAnn(false);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      await apiRequest(`/api/announcements/${id}`, { method: 'DELETE' });
      setAnnouncements((prev) => prev.filter((a) => a._id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete announcement.');
    }
  };

  const categoryLabel = (cat?: AnnouncementCategory) => {
    if (cat === 'Holiday') return tr('catHoliday');
    if (cat === 'Exam') return tr('catExam');
    if (cat === 'Update') return tr('catUpdate');
    return tr('catNotice');
  };

  const targetLabel = (ann: Announcement) => {
    if (ann.targetRole === 'class') {
      const cName = typeof ann.targetClassId === 'object' ? ann.targetClassId?.name : '';
      return cName ? `${tr('classLabel')}: ${cName}` : tr('specificClassOnly');
    }
    if (ann.targetRole === 'student') return tr('studentsOnly');
    if (ann.targetRole === 'teacher') return tr('teachersOnly');
    if (ann.targetRole === 'parent') return tr('parentsOnly');
    if (ann.targetRole === 'accountant') return tr('accountantsOnly');
    return tr('allUsers');
  };

  const symbol = settings?.currencySymbol || '$';
  const code = settings?.currencyCode || 'USD';
  const showFinancials = user?.role === 'admin' || user?.role === 'accountant';
  const isAccountant = user?.role === 'accountant';

  // Wave data: attendance trend for admin/teacher; fee collection rate by class for accountant
  const waveData: WavePoint[] = useMemo(() => {
    if (!stats) return [];
    if (isAccountant) {
      return stats.feeByClass.slice(0, 7).map((row) => {
        const total = row.collected + row.outstanding;
        const pct = total > 0 ? Math.round((row.collected / total) * 100) : 0;
        return {
          label: row.className,
          subLabel: row.className,
          value: pct,
          detail: `${formatMoney(row.collected, symbol, code)} / ${formatMoney(total, symbol, code)}`,
        };
      });
    }
    return stats.attendanceTrend.map((day) => ({
      label: day.label,
      subLabel: day.date,
      value: day.total > 0 ? day.rate : 0,
      detail: day.total > 0 ? `${day.present}/${day.total}` : tr('noData'),
    }));
  }, [stats, isAccountant, symbol, code, tr]);

  const peakIndex = useMemo(() => {
    if (waveData.length === 0) return 0;
    let bestIdx = 0;
    for (let i = 1; i < waveData.length; i++) {
      if (waveData[i].value >= waveData[bestIdx].value) bestIdx = i;
    }
    return bestIdx;
  }, [waveData]);

  const highlightedIndex =
    activeWaveIndex !== null && activeWaveIndex < waveData.length ? activeWaveIndex : peakIndex;

  const waveGeometry = useMemo(() => {
    const svgW = 560;
    const padX = 28;
    const minY = 30;
    const maxY = 152;
    const spanX = svgW - padX * 2;
    const coords = waveData.map((pt, idx) => {
      const x = waveData.length === 1 ? svgW / 2 : padX + (idx / (waveData.length - 1)) * spanX;
      const y = maxY - (Math.max(0, Math.min(100, pt.value)) / 100) * (maxY - minY);
      return { x, y, ...pt };
    });
    const { linePath, areaPath } = buildSmoothWavePath(coords);
    return { coords, linePath, areaPath };
  }, [waveData]);

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-16 rounded-3xl glass-card animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 h-72 rounded-3xl glass-card animate-pulse" />
          <div className="lg:col-span-4 space-y-4">
            <div className="h-24 rounded-3xl glass-card animate-pulse" />
            <div className="h-24 rounded-3xl glass-card animate-pulse" />
            <div className="h-24 rounded-3xl glass-card animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="p-5 rounded-3xl glass-card border border-rose-300/70 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">
        {error || tr('noData')}
      </div>
    );
  }

  // Top 3 vibrant gradient KPI cards (stacked on right column matching reference layout)
  const rightStackCards = [
    {
      label: tr('totalStudents'),
      value: stats.totalStudents.toLocaleString(),
      sub: `${stats.totalClasses} ${tr('totalClasses')}`,
      icon: GraduationCap,
      gradient: 'from-violet-600 via-indigo-600 to-purple-600',
      shadow: 'shadow-indigo-500/25',
      onClickTab: 'students' as NavTabId,
    },
    {
      label: user?.role === 'admin' ? tr('totalTeachers') : tr('totalClasses'),
      value:
        user?.role === 'admin'
          ? stats.totalTeachers.toLocaleString()
          : stats.totalClasses.toLocaleString(),
      sub:
        user?.role === 'admin'
          ? `${stats.totalClasses} ${tr('totalClasses')}`
          : settings?.academicYear || '2026-2027',
      icon: user?.role === 'admin' ? Users : BookOpen,
      gradient: 'from-sky-500 via-blue-600 to-indigo-600',
      shadow: 'shadow-sky-500/25',
      onClickTab: (user?.role === 'admin' ? 'teachers' : 'classes') as NavTabId,
    },
    showFinancials
      ? {
          label: tr('totalFeesCollected'),
          value: formatMoney(stats.totalFeesCollected, symbol, code),
          sub: `${tr('outstanding')}: ${formatMoney(stats.outstandingFees, symbol, code)}`,
          icon: Wallet,
          gradient: 'from-rose-500 via-pink-600 to-orange-500',
          shadow: 'shadow-rose-500/25',
          onClickTab: 'fees' as NavTabId,
        }
      : {
          label: tr('todayAttendance'),
          value: `${stats.todayAttendanceRate}%`,
          sub:
            stats.todayMarked > 0
              ? `${stats.todayPresent}/${stats.todayMarked} ${tr('studentsMarkedToday')}`
              : tr('noAttendanceToday'),
          icon: ClipboardCheck,
          gradient: 'from-emerald-500 via-teal-600 to-cyan-600',
          shadow: 'shadow-emerald-500/25',
          onClickTab: 'attendance' as NavTabId,
        },
  ];

  // Donut Chart calculation
  const totalFeePool = Math.max(1, stats.totalFeesCollected + stats.outstandingFees);
  const feeCollectedPct = Math.round((stats.totalFeesCollected / totalFeePool) * 100);
  const feeOutstandingPct = Math.max(0, 100 - feeCollectedPct);

  const donutRadius = 52;
  const donutCircumference = 2 * Math.PI * donutRadius;

  const donutPrimaryPct = showFinancials ? feeCollectedPct : stats.todayAttendanceRate;
  const donutSegments = showFinancials
    ? [
        {
          label: tr('collected'),
          pct: feeCollectedPct,
          amount: formatMoney(stats.totalFeesCollected, symbol, code),
          color: '#6366F1',
          dotClass: 'bg-indigo-500',
        },
        {
          label: tr('outstanding'),
          pct: feeOutstandingPct,
          amount: formatMoney(stats.outstandingFees, symbol, code),
          color: '#F43F5E',
          dotClass: 'bg-rose-500',
        },
        ...(typeof stats.totalExpenses === 'number'
          ? [
              {
                label: tr('totalExpenses'),
                pct: Math.min(100, Math.round((stats.totalExpenses / totalFeePool) * 100)),
                amount: formatMoney(stats.totalExpenses, symbol, code),
                color: '#F59E0B',
                dotClass: 'bg-amber-500',
              },
            ]
          : []),
      ]
    : [
        {
          label: tr('present'),
          pct: stats.todayAttendanceRate,
          amount: `${stats.todayPresent} ${tr('navStudents')}`,
          color: '#6366F1',
          dotClass: 'bg-indigo-500',
        },
        {
          label: lang === 'so' ? 'Maqan / Aan la calaamadin' : 'Absent / Unmarked',
          pct: Math.max(0, 100 - stats.todayAttendanceRate),
          amount: `${Math.max(0, stats.todayMarked - stats.todayPresent)}`,
          color: '#38BDF8',
          dotClass: 'bg-sky-400',
        },
      ];

  // Multi-hue gradient bars for the right middle card
  const barColors = [
    'from-sky-400 to-blue-600',
    'from-indigo-400 to-violet-600',
    'from-violet-400 to-purple-600',
    'from-fuchsia-400 to-pink-600',
    'from-rose-400 to-orange-500',
    'from-amber-400 to-orange-500',
    'from-cyan-400 to-sky-600',
  ];

  const barItems = showFinancials
    ? stats.feeByClass.slice(0, 7).map((row) => {
        const total = row.collected + row.outstanding;
        const pct = total > 0 ? Math.round((row.collected / total) * 100) : 0;
        return {
          label: row.className,
          pct,
          tooltip: `${row.className}: ${formatMoney(row.collected, symbol, code)} / ${formatMoney(total, symbol, code)} (${pct}%)`,
        };
      })
    : stats.attendanceTrend.map((day) => ({
        label: day.label,
        pct: day.total > 0 ? day.rate : 0,
        tooltip: `${day.date}: ${day.present}/${day.total} (${day.rate}%)`,
      }));

  // Quick Action Frosted Tiles (bottom row matching reference)
  const quickActions: Array<{
    title: string;
    sub: string;
    tab: NavTabId;
    icon: React.ComponentType<{ className?: string }>;
    iconGradient: string;
  }> =
    user?.role === 'accountant'
      ? [
          {
            title: tr('navFees'),
            sub: tr('collected'),
            tab: 'fees',
            icon: Wallet,
            iconGradient: 'from-violet-500 to-indigo-600 shadow-indigo-500/30',
          },
          {
            title: tr('navStudents'),
            sub: `${stats.totalStudents} ${tr('active')}`,
            tab: 'students',
            icon: GraduationCap,
            iconGradient: 'from-sky-400 to-blue-600 shadow-blue-500/30',
          },
          {
            title: tr('navReports'),
            sub: lang === 'so' ? 'Warbixinno' : 'Statements',
            tab: 'reports',
            icon: Printer,
            iconGradient: 'from-pink-500 to-rose-500 shadow-rose-500/30',
          },
          {
            title: tr('navProfile'),
            sub: lang === 'so' ? 'Akoonka' : 'Account',
            tab: 'profile',
            icon: Users,
            iconGradient: 'from-amber-400 to-orange-500 shadow-orange-500/30',
          },
        ]
      : [
          {
            title: tr('navStudents'),
            sub: `${stats.totalStudents} ${tr('active')}`,
            tab: 'students',
            icon: GraduationCap,
            iconGradient: 'from-violet-500 to-indigo-600 shadow-indigo-500/30',
          },
          {
            title: tr('navAttendance'),
            sub: `${stats.todayAttendanceRate}% ${lang === 'so' ? 'Maanta' : 'Today'}`,
            tab: 'attendance',
            icon: ClipboardCheck,
            iconGradient: 'from-sky-400 to-blue-600 shadow-blue-500/30',
          },
          {
            title: tr('navExams'),
            sub: lang === 'so' ? 'Imtixaanka & Natiijada' : 'Schedules & Results',
            tab: 'exams',
            icon: FileSpreadsheet,
            iconGradient: 'from-pink-500 to-rose-500 shadow-rose-500/30',
          },
          {
            title: showFinancials ? tr('navFees') : tr('navTimetable'),
            sub: showFinancials
              ? formatMoney(stats.totalFeesCollected, symbol, code)
              : `${stats.totalClasses} ${tr('totalClasses')}`,
            tab: showFinancials ? 'fees' : 'timetable',
            icon: showFinancials ? Wallet : CalendarDays,
            iconGradient: 'from-amber-400 to-orange-500 shadow-orange-500/30',
          },
        ];

  const activePoint = waveGeometry.coords[highlightedIndex];

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white">
            {lang === 'so' ? `Ku Soo Dhawoow, ${user?.name || ''}!` : `Welcome Back, ${user?.name || ''}!`}
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            <span className="font-semibold text-indigo-700 dark:text-indigo-300">
              {settings?.schoolName || tr('appName')}
            </span>
            {' · '}
            {tr('academicYear')}:{' '}
            <span className="font-mono font-medium">{settings?.academicYear || '2026-2027'}</span>
            {settings?.schoolAddress ? ` · ${settings.schoolAddress}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadDashboard()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass-card text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5 text-indigo-500" />
          <span>{lang === 'so' ? 'Cusbooneysii' : 'Refresh Data'}</span>
        </button>
      </div>

      {/* Top Bento: Smooth Wave Area Chart (8 cols) + Stacked Vivid Gradient Stat Cards (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Smooth Wave Area Chart Card */}
        <div className="lg:col-span-8 glass-card rounded-[26px] p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div>
              <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {isAccountant ? tr('feeBreakdownByClass') : tr('attendanceLast7Days')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activePoint
                  ? `${activePoint.subLabel} · ${activePoint.detail} (${activePoint.value}%)`
                  : lang === 'so'
                  ? 'Guji dhibic kasta si aad u aragto faahfaahinta'
                  : 'Hover or tap any point to inspect details'}
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-white/80 dark:bg-slate-800/80 border border-white dark:border-white/10 text-xs font-mono font-semibold text-indigo-700 dark:text-indigo-300 tabular-nums shadow-xs">
              0% – 100%
            </span>
          </div>

          {waveData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
              {tr('noData')}
            </div>
          ) : (
            <div className="relative pt-2">
              <svg
                viewBox="0 0 560 190"
                className="w-full h-52 sm:h-56 overflow-visible select-none"
                role="img"
                aria-label={isAccountant ? tr('feeBreakdownByClass') : tr('attendanceLast7Days')}
              >
                <defs>
                  <linearGradient id="waveLineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#4F46E5" />
                    <stop offset="55%" stopColor="#8B5CF6" />
                    <stop offset="100%" stopColor="#EC4899" />
                  </linearGradient>
                  <linearGradient id="waveFillGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#6366F1" stopOpacity="0.42" />
                    <stop offset="55%" stopColor="#60A5FA" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#F472B6" stopOpacity="0.34" />
                  </linearGradient>
                </defs>

                {/* Horizontal Grid Guidelines */}
                {[30, 70, 110, 152].map((yPos) => (
                  <line
                    key={yPos}
                    x1="20"
                    y1={yPos}
                    x2="540"
                    y2={yPos}
                    stroke="currentColor"
                    className="text-slate-300/60 dark:text-slate-700/60"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                ))}

                {/* Smooth Area Fill */}
                <path d={waveGeometry.areaPath} fill="url(#waveFillGrad)" />

                {/* Smooth Glowing Curve Line */}
                <path
                  d={waveGeometry.linePath}
                  fill="none"
                  stroke="url(#waveLineGrad)"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />

                {/* Active Vertical Guideline */}
                {activePoint && (
                  <line
                    x1={activePoint.x}
                    y1={activePoint.y}
                    x2={activePoint.x}
                    y2="165"
                    stroke="#6366F1"
                    strokeDasharray="3 3"
                    strokeOpacity="0.45"
                    strokeWidth="1.5"
                  />
                )}

                {/* Interactive Data Points */}
                {waveGeometry.coords.map((pt, idx) => {
                  const isActive = idx === highlightedIndex;
                  return (
                    <g
                      key={`${pt.label}-${idx}`}
                      className="cursor-pointer"
                      onMouseEnter={() => setActiveWaveIndex(idx)}
                      onClick={() => setActiveWaveIndex(idx)}
                    >
                      <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
                      {isActive && (
                        <circle cx={pt.x} cy={pt.y} r="9" fill="#6366F1" fillOpacity="0.22" />
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 5.5 : 3.5}
                        fill={isActive ? '#4F46E5' : '#FFFFFF'}
                        stroke={isActive ? '#FFFFFF' : '#6366F1'}
                        strokeWidth="2.5"
                      />
                      <text
                        x={pt.x}
                        y="182"
                        textAnchor="middle"
                        className="fill-slate-600 dark:fill-slate-300 text-[10px] font-mono"
                      >
                        {pt.label.length > 8 ? pt.label.slice(0, 7) : pt.label}
                      </text>
                    </g>
                  );
                })}

                {/* Highlight Callout Pill */}
                {activePoint && (
                  <g
                    transform={`translate(${Math.min(490, Math.max(70, activePoint.x))}, ${Math.max(
                      18,
                      activePoint.y - 22
                    )})`}
                  >
                    <rect
                      x="-32"
                      y="-14"
                      width="64"
                      height="24"
                      rx="12"
                      fill="#1E1B4B"
                      className="dark:fill-indigo-500"
                    />
                    <text
                      x="0"
                      y="2"
                      textAnchor="middle"
                      fill="#FFFFFF"
                      className="text-[11px] font-mono font-bold"
                    >
                      {activePoint.value}%
                    </text>
                  </g>
                )}
              </svg>
            </div>
          )}
        </div>

        {/* Right Column: 3 Stacked Vivid Gradient Stat Cards */}
        <div className="lg:col-span-4 flex flex-col justify-between gap-4">
          {rightStackCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={() => onNavigate?.(card.onClickTab)}
                className={`group text-left rounded-[24px] p-4 sm:p-5 bg-gradient-to-br ${card.gradient} text-white shadow-lg ${card.shadow} hover:scale-[1.015] transition-all flex items-center justify-between gap-3.5 relative overflow-hidden`}
              >
                <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-white/15 blur-xl pointer-events-none" />
                <div className="flex items-center gap-3.5 min-w-0 relative">
                  <div className="w-11 h-11 rounded-2xl bg-white/22 backdrop-blur-md border border-white/30 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white/85 truncate">{card.label}</div>
                    <div className="font-display text-2xl font-bold tracking-tight tabular-nums leading-tight mt-0.5 truncate">
                      {card.value}
                    </div>
                    <div className="text-[11px] text-white/85 truncate mt-0.5">{card.sub}</div>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-white/75 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Extra Financial KPI Strip for Admin / Accountant so all 4 financial figures stay prominent */}
      {showFinancials && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="glass-card rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {tr('outstandingFees')}
              </div>
              <div className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {formatMoney(stats.outstandingFees, symbol, code)}
              </div>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-amber-100/90 dark:bg-amber-950/60 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
          </div>

          <div className="glass-card rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {tr('totalExpenses')}
              </div>
              <div className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {formatMoney(stats.totalExpenses || 0, symbol, code)}
              </div>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-rose-100/90 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0">
              <TrendingDown className="w-5 h-5" />
            </div>
          </div>

          <div className="glass-card rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {tr('netBalance')}
              </div>
              <div className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {formatMoney(stats.netBalance ?? stats.totalFeesCollected, symbol, code)}
              </div>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-indigo-100/90 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
              <Scale className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {/* Middle Bento Row: Donut Overview (7 cols) + Gradient Bars Activity (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Donut Overview Card */}
        <div className="lg:col-span-7 glass-card rounded-[26px] p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {showFinancials
                ? lang === 'so'
                  ? 'Guudmarka Lacagaha'
                  : 'Fee Overview'
                : lang === 'so'
                ? 'Guudmarka Xaadirinta Maanta'
                : 'Attendance Overview'}
            </h3>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {settings?.academicYear || '2026-2027'}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6 sm:gap-8 my-auto">
            {/* Multi-segment SVG Donut */}
            <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 132 132" className="w-36 h-36 -rotate-90">
                <circle
                  cx="66"
                  cy="66"
                  r={donutRadius}
                  fill="none"
                  stroke="currentColor"
                  className="text-slate-200/75 dark:text-slate-800"
                  strokeWidth="16"
                />
                {(() => {
                  let offset = 0;
                  return donutSegments.slice(0, 2).map((seg) => {
                    const segLen = (seg.pct / 100) * donutCircumference;
                    const dashArray = `${segLen} ${donutCircumference}`;
                    const dashOffset = -offset;
                    offset += segLen;
                    return (
                      <circle
                        key={seg.label}
                        cx="66"
                        cy="66"
                        r={donutRadius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="16"
                        strokeLinecap="round"
                        strokeDasharray={dashArray}
                        strokeDashoffset={dashOffset}
                      />
                    );
                  });
                })()}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {donutPrimaryPct}%
                </span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {showFinancials ? tr('collected') : tr('present')}
                </span>
              </div>
            </div>

            {/* Right Legend Rows */}
            <div className="flex-1 w-full space-y-3">
              {donutSegments.map((seg) => (
                <div
                  key={seg.label}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-white/60 dark:bg-slate-800/55 border border-white/80 dark:border-white/10"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-3 h-3 rounded-full shrink-0 ${seg.dotClass}`} />
                    <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {seg.label}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-xs sm:text-sm font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                      {seg.pct}%
                    </span>
                    <span className="ml-2 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums hidden sm:inline">
                      {seg.amount}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Multi-Color Gradient Bar Card */}
        <div className="lg:col-span-5 glass-card rounded-[26px] p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {showFinancials ? tr('feeBreakdownByClass') : tr('attendanceLast7Days')}
            </h3>
            <span className="px-2.5 py-1 rounded-full bg-white/75 dark:bg-slate-800/75 text-[11px] font-semibold text-slate-600 dark:text-slate-300 border border-white dark:border-white/10">
              {showFinancials ? (lang === 'so' ? 'Fasalada' : 'By Class') : '7 Days'}
            </span>
          </div>

          {barItems.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
              {tr('noData')}
            </div>
          ) : (
            <div className="h-48 flex items-end justify-between gap-2.5 pt-4">
              {barItems.map((bar, idx) => (
                <div
                  key={`${bar.label}-${idx}`}
                  title={bar.tooltip}
                  className="flex-1 flex flex-col items-center gap-2 h-full justify-end group"
                >
                  <div className="text-[10px] font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                    {bar.pct}%
                  </div>
                  <div className="w-full max-w-[26px] h-32 rounded-full bg-white/65 dark:bg-slate-800/70 p-0.5 flex items-end overflow-hidden border border-white/80 dark:border-white/10">
                    <div
                      className={`w-full rounded-full bg-gradient-to-t ${barColors[idx % barColors.length]} transition-all duration-300 group-hover:brightness-110`}
                      style={{ height: `${Math.max(10, bar.pct)}%` }}
                    />
                  </div>
                  <div className="text-[10px] font-mono text-slate-600 dark:text-slate-300 truncate max-w-full">
                    {bar.label.length > 6 ? bar.label.slice(0, 5) : bar.label}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Quick Action Frosted Tiles Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.tab + action.title}
              type="button"
              onClick={() => onNavigate?.(action.tab)}
              className="group glass-card rounded-[24px] p-4 sm:p-5 flex flex-col items-center text-center hover:-translate-y-0.5 hover:bg-white/90 dark:hover:bg-slate-800/85 transition-all"
            >
              <div
                className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${action.iconGradient} text-white flex items-center justify-center shadow-lg mb-3 group-hover:scale-105 transition-transform`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                {action.title}
              </div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate max-w-full">
                {action.sub}
              </div>
            </button>
          );
        })}
      </div>

      {/* School Announcements */}
      <div className="glass-card rounded-[26px] p-5 sm:p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/25">
              <Megaphone className="w-4 h-4" />
            </div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {tr('announcementsTitle')}
            </h3>
          </div>
          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => {
                setAnnForm({
                  title: '',
                  content: '',
                  category: 'Notice',
                  targetRole: 'all',
                  targetClassId: classes[0]?._id || '',
                  eventDate: '',
                });
                setAnnOpen(true);
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-xs font-semibold shadow-md shadow-indigo-500/25 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{tr('addAnnouncement')}</span>
            </button>
          )}
        </div>

        {announcements.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{tr('noAnnouncements')}</p>
        ) : (
          <div className="divide-y divide-slate-200/65 dark:divide-white/10">
            {announcements.map((ann) => (
              <div
                key={ann._id}
                className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900 dark:text-white">
                      {ann.title}
                    </span>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      {categoryLabel(ann.category)}
                      {ann.eventDate ? ` · ${ann.eventDate}` : ''}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                    {ann.content}
                  </p>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {ann.authorName} · {ann.createdAt.slice(0, 10)} · {targetLabel(ann)}
                  </div>
                </div>
                {user?.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteAnnouncement(ann._id)}
                    className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
                    title={tr('delete')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Announcement Modal */}
      <Modal
        open={annOpen}
        onClose={() => setAnnOpen(false)}
        title={tr('addAnnouncement')}
      >
        <form onSubmit={handlePostAnnouncement} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {tr('announcementTitle')}
            </label>
            <input
              type="text"
              required
              value={annForm.title}
              onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tr('announcementCategory')}
              </label>
              <select
                value={annForm.category}
                onChange={(e) =>
                  setAnnForm({ ...annForm, category: e.target.value as AnnouncementCategory })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="Notice">{tr('catNotice')}</option>
                <option value="Holiday">{tr('catHoliday')}</option>
                <option value="Exam">{tr('catExam')}</option>
                <option value="Update">{tr('catUpdate')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tr('eventDateOptional')}
              </label>
              <input
                type="date"
                value={annForm.eventDate}
                onChange={(e) => setAnnForm({ ...annForm, eventDate: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tr('targetAudience')}
              </label>
              <select
                value={annForm.targetRole}
                onChange={(e) =>
                  setAnnForm({ ...annForm, targetRole: e.target.value as AnnouncementTarget })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="all">{tr('allUsers')}</option>
                <option value="student">{tr('studentsOnly')}</option>
                <option value="teacher">{tr('teachersOnly')}</option>
                <option value="parent">{tr('parentsOnly')}</option>
                <option value="accountant">{tr('accountantsOnly')}</option>
                <option value="class">{tr('specificClassOnly')}</option>
              </select>
            </div>

            {annForm.targetRole === 'class' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {tr('selectClass')}
                </label>
                <select
                  required
                  value={annForm.targetClassId}
                  onChange={(e) => setAnnForm({ ...annForm, targetClassId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  <option value="">-- {tr('selectClass')} --</option>
                  {classes.map((cls) => (
                    <option key={cls._id} value={cls._id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {tr('announcementBody')}
            </label>
            <textarea
              rows={4}
              required
              value={annForm.content}
              onChange={(e) => setAnnForm({ ...annForm, content: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setAnnOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
            >
              {tr('cancel')}
            </button>
            <button
              type="submit"
              disabled={postingAnn}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-sm font-semibold disabled:opacity-60"
            >
              {postingAnn ? tr('loading') : tr('postAnnouncement')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
