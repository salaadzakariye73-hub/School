import { useState } from 'react';
import { ChevronDown, ChevronRight, ShieldCheck, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { API_GROUPS, ARCHITECTURE_ASSESSMENT } from '../../data/architecture/mongoSchemaDocs';
import type { AssessmentItem } from '../../data/architecture/types';

interface TechnicalDocsViewProps {
  mode: 'technical' | 'analysis';
}

const ENV_VAR_INVENTORY = [
  { name: 'MONGODB_URI', scope: 'Server only', purpose: 'MongoDB Atlas connection URI (required for DB persistence).' },
  { name: 'JWT_SECRET', scope: 'Server only', purpose: 'HMAC secret signing 12-hour auth JWTs and QR device cookies.' },
  { name: 'PORT', scope: 'Server only', purpose: 'HTTP port Express binds to (defaults to 3000).' },
  { name: 'CORS_ORIGIN', scope: 'Server only', purpose: 'Comma-separated allowed origins when frontend is hosted separately.' },
  { name: 'SERVE_FRONTEND', scope: 'Server only', purpose: 'Serves dist/ SPA from Express when not set to "false".' },
  { name: 'VITE_API_URL', scope: 'Client build', purpose: 'Optional backend base URL for split Cloudflare Pages deployment.' },
  { name: 'SMS_PROVIDER', scope: 'Server only', purpose: 'Optional gateway selector: twilio | africastalking | webhook.' },
  { name: 'TWILIO_ACCOUNT_SID / AUTH_TOKEN / FROM_NUMBER', scope: 'Server only', purpose: 'Optional Twilio SMS reminder credentials.' },
  { name: 'AFRICAS_TALKING_API_KEY / USERNAME / SENDER_ID', scope: 'Server only', purpose: "Optional Africa's Talking SMS credentials." },
  { name: 'SMS_WEBHOOK_URL / AUTH_TOKEN', scope: 'Server only', purpose: 'Optional public HTTPS webhook endpoint with SSRF host blocking.' },
];

const SECURITY_CONTROLS = [
  { title: 'In-Memory JWT Storage', detail: 'Tokens live strictly inside JS memory in src/utils/api.ts rather than localStorage, minimizing XSS token extraction risk.' },
  { title: 'Password Hashing', detail: 'All passwords are stored using bcryptjs with cost factor 12 and stripped via .select("-passwordHash") on API responses.' },
  { title: 'RBAC Enforcement', detail: 'Every protected route uses authenticateJWT + requireRoles(...). Teachers are further scoped to assigned classes via getTeacherAssignedClassIds().' },
  { title: 'QR Check-In Anti-Proxy Lock', detail: 'POST /api/checkin enforces one student per device using both client deviceId and HMAC-SHA256 HttpOnly SameSite=None Partitioned cookies.' },
  { title: 'SSRF-Guarded SMS Webhook', detail: 'server/services/smsProvider.ts rejects private IP ranges, localhost, link-local, and non-HTTP(S) URLs before issuing webhook requests.' },
  { title: 'Zero Secret Exposure in Docs', detail: 'This documentation lists environment variable names and purposes only; no keys, tokens, URIs, or production records are read or displayed.' },
];

export function TechnicalDocsView({ mode }: TechnicalDocsViewProps) {
  const [openSection, setOpenSection] = useState<string>('rbac');
  const [priorityFilter, setPriorityFilter] = useState<'All' | AssessmentItem['priority']>('All');

  const filteredAssessment = ARCHITECTURE_ASSESSMENT.filter((item) =>
    priorityFilter === 'All' ? true : item.priority === priorityFilter
  );

  if (mode === 'analysis') {
    return (
      <div className="space-y-6">
        {/* Executive Assessment Summary */}
        <div className="glass-card rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-indigo-500 shrink-0" />
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Architecture Assessment Report
            </h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-4xl">
            Dugsiga SMS demonstrates a pragmatic, well-organized full-stack architecture using React 19,
            Express 4, TypeScript, and MongoDB Atlas (Mongoose 9). Embedded document patterns are used
            effectively for Attendance sheets, Exam marks, Terms, Promotion history, and Grading rules,
            minimizing cross-collection joins while keeping REST routes clearly separated by role.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-200/70 dark:border-slate-800/80 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">High Priority Findings</span>
              <span className="font-display text-xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                {ARCHITECTURE_ASSESSMENT.filter((i) => i.priority === 'High').length}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Medium Priority Findings</span>
              <span className="font-display text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                {ARCHITECTURE_ASSESSMENT.filter((i) => i.priority === 'Medium').length}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Low Priority Enhancements</span>
              <span className="font-display text-xl font-bold tabular-nums text-slate-700 dark:text-slate-200">
                {ARCHITECTURE_ASSESSMENT.filter((i) => i.priority === 'Low').length}
              </span>
            </div>
          </div>
        </div>

        {/* Priority Filter */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white/75 dark:bg-slate-900/75 border border-slate-200/80 dark:border-slate-800 w-fit">
          {(['All', 'High', 'Medium', 'Low'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPriorityFilter(p)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                priorityFilter === p
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        {/* Findings List */}
        <div className="glass-card rounded-2xl divide-y divide-slate-200/70 dark:divide-slate-800/80 overflow-hidden">
          {filteredAssessment.map((item) => {
            const colorClass =
              item.priority === 'High'
                ? 'text-rose-700 dark:text-rose-400'
                : item.priority === 'Medium'
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-slate-600 dark:text-slate-400';

            return (
              <div key={item.id} className="p-5 space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${colorClass}`} />
                  <span className={`font-semibold ${colorClass}`}>{item.priority} Priority</span>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span className="text-slate-500 dark:text-slate-400">{item.category}</span>
                </div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
                  <div>
                    <strong className="text-slate-800 dark:text-slate-200 block mb-0.5">Verified Evidence</strong>
                    <span className="font-mono text-[11px]">{item.evidence}</span>
                  </div>
                  <div>
                    <strong className="text-slate-800 dark:text-slate-200 block mb-0.5">Impact</strong>
                    {item.impact}
                  </div>
                  <div>
                    <strong className="text-slate-800 dark:text-slate-200 block mb-0.5">Recommendation</strong>
                    {item.recommendation}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Testing & Implementation Verification Report */}
        <div className="glass-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Non-Destructive Integration Verification
            </h3>
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300">
            <li>Existing MongoDB database schemas and records remain completely untouched.</li>
            <li>No SQL database migrations, destructive queries, or mock backends were introduced.</li>
            <li>All existing authentication routes, role tabs, portals, and Excel importers stay intact.</li>
            <li>UML Documentation module is restricted exclusively to School Admin (role: admin).</li>
            <li>Mermaid diagrams render locally in the browser with securityLevel=&quot;strict&quot;.</li>
            <li>Dual-theme (Light/Dark) and responsive desktop/mobile layouts verified with tsc + vite build.</li>
          </ul>
        </div>
      </div>
    );
  }

  const sections = [
    { id: 'rbac', title: 'REST API Inventory & Role-Based Access Matrix (21 Groups / 27 Modules)' },
    { id: 'security', title: 'Security Architecture & Safeguards' },
    { id: 'env', title: 'Environment Configuration Keys (Names Only — Zero Values Exposed)' },
    { id: 'backup', title: 'Backup, Restore & Operational Scope' },
  ];

  return (
    <div className="space-y-4">
      {sections.map((sec) => {
        const isOpen = openSection === sec.id;
        return (
          <div key={sec.id} className="glass-card rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenSection(isOpen ? '' : sec.id)}
              className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-white/40 dark:hover:bg-slate-800/40 transition-colors"
            >
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                {sec.title}
              </h3>
              {isOpen ? (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>

            {isOpen && sec.id === 'rbac' && (
              <div className="border-t border-slate-200/60 dark:border-slate-800/80 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-5 font-semibold">Route Prefix</th>
                      <th className="py-2.5 pr-4 font-semibold">Auth Mode</th>
                      <th className="py-2.5 pr-4 font-semibold">Allowed Roles</th>
                      <th className="py-2.5 pr-4 font-semibold">Endpoints</th>
                      <th className="py-2.5 px-5 font-semibold">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/60">
                    {API_GROUPS.map((g) => (
                      <tr key={g.prefix} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 align-top">
                        <td className="py-2.5 px-5 font-mono font-semibold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                          {g.prefix}
                          <div className="text-[10px] font-normal text-slate-400 mt-0.5">{g.routeFile}</div>
                        </td>
                        <td className="py-2.5 pr-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">{g.authMode}</td>
                        <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300">{g.allowedRoles.join('; ')}</td>
                        <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-500 dark:text-slate-400">{g.endpoints.join(', ')}</td>
                        <td className="py-2.5 px-5 text-slate-600 dark:text-slate-300">{g.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {isOpen && sec.id === 'security' && (
              <div className="px-5 pb-5 pt-2 border-t border-slate-200/60 dark:border-slate-800/80 grid grid-cols-1 md:grid-cols-2 gap-4">
                {SECURITY_CONTROLS.map((ctrl) => (
                  <div key={ctrl.title} className="text-xs space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-white">{ctrl.title}</div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{ctrl.detail}</p>
                  </div>
                ))}
              </div>
            )}

            {isOpen && sec.id === 'env' && (
              <div className="border-t border-slate-200/60 dark:border-slate-800/80 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-5 font-semibold">Variable Name</th>
                      <th className="py-2.5 pr-4 font-semibold">Scope</th>
                      <th className="py-2.5 px-5 font-semibold">Purpose</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/60">
                    {ENV_VAR_INVENTORY.map((env) => (
                      <tr key={env.name}>
                        <td className="py-2 px-5 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">{env.name}</td>
                        <td className="py-2 pr-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">{env.scope}</td>
                        <td className="py-2 px-5 text-slate-600 dark:text-slate-300">{env.purpose}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {isOpen && sec.id === 'backup' && (
              <div className="px-5 pb-5 pt-2 border-t border-slate-200/60 dark:border-slate-800/80 space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <p>
                  <strong className="text-slate-900 dark:text-white">Exported Collections (14):</strong>{' '}
                  <span className="font-mono">
                    SchoolSettings, AcademicYear, Classroom, Teacher, Student, Attendance, Examination,
                    ExamSchedule, ExamResult, FeePayment, Expense, Timetable, Homework, Announcement
                  </span>
                </p>
                <p>
                  <strong className="text-slate-900 dark:text-white">Excluded Collections (4):</strong>{' '}
                  <span className="font-mono">User</span> (excluded deliberately so credentials are never leaked and Admin stays logged in during restore),{' '}
                  <span className="font-mono">SmsAutomationSettings</span>,{' '}
                  <span className="font-mono">SmsNotificationLog</span>, and{' '}
                  <span className="font-mono">AttendanceQrSession</span>.
                </p>
                <p>
                  <strong className="text-slate-900 dark:text-white">Bilingual UI Strategy:</strong>{' '}
                  English (<span className="font-mono">en</span>) and Somali (<span className="font-mono">so</span>) translations live in{' '}
                  <span className="font-mono">src/i18n/translations.ts</span> with instant switching via{' '}
                  <span className="font-mono">ThemeContext</span>.
                </p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
