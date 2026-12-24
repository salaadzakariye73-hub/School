import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Boxes,
  ClipboardCheck,
  Database,
  FileCode2,
  GitBranch,
  Layers,
  LayoutGrid,
  Search,
  Server,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { UML_DIAGRAMS } from '../data/architecture/umlDiagrams';
import { API_GROUPS, ARCHITECTURE_ASSESSMENT, MONGO_COLLECTIONS } from '../data/architecture/mongoSchemaDocs';
import type { DocSectionId, UmlDiagramDefinition } from '../data/architecture/types';
import { MermaidViewer } from '../components/architecture/MermaidViewer';
import { MongoDbDocsView } from '../components/architecture/MongoDbDocsView';
import { TechnicalDocsView } from '../components/architecture/TechnicalDocsView';

interface NavSectionConfig {
  id: DocSectionId;
  label: string;
  shortLabel: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  count?: number;
}

const DOC_SECTIONS: NavSectionConfig[] = [
  {
    id: 'overview',
    label: 'Architecture Overview',
    shortLabel: 'Overview',
    description: 'Verified stack, system boundaries, and diagram directory.',
    icon: LayoutGrid,
  },
  {
    id: 'useCase',
    label: 'Use Case Diagram',
    shortLabel: 'Use Cases',
    description: 'Five verified actors and their real module permissions.',
    icon: Users,
    count: 1,
  },
  {
    id: 'classDiagram',
    label: 'Class Diagram',
    shortLabel: 'Classes',
    description: 'MongoDB-compatible UML classes across all 18 collections.',
    icon: Boxes,
    count: 3,
  },
  {
    id: 'sequence',
    label: 'Sequence Diagrams',
    shortLabel: 'Sequences',
    description: 'End-to-end API, auth, validation, and MongoDB flows.',
    icon: GitBranch,
    count: 6,
  },
  {
    id: 'activity',
    label: 'Activity Diagrams',
    shortLabel: 'Activities',
    description: 'Workflows, decision branches, and error-handling paths.',
    icon: Activity,
    count: 6,
  },
  {
    id: 'component',
    label: 'Component Diagram',
    shortLabel: 'Components',
    description: 'Frontend, Express routes, services, models, and external gateways.',
    icon: Layers,
    count: 1,
  },
  {
    id: 'deployment',
    label: 'Deployment Diagram',
    shortLabel: 'Deployment',
    description: 'Browser, Render/Node runtime, MongoDB Atlas, and optional SMS.',
    icon: Server,
    count: 1,
  },
  {
    id: 'mongodb',
    label: 'MongoDB Architecture',
    shortLabel: 'MongoDB',
    description: '18 schemas, embedded docs, ObjectId refs, indexes, and ER map.',
    icon: Database,
    count: MONGO_COLLECTIONS.length,
  },
  {
    id: 'technical',
    label: 'Technical Documentation',
    shortLabel: 'Tech Docs',
    description: 'API/RBAC matrix, security controls, env names, and backup scope.',
    icon: FileCode2,
  },
  {
    id: 'analysis',
    label: 'System Analysis',
    shortLabel: 'Analysis',
    description: 'Architecture assessment, findings, and verification checklist.',
    icon: ShieldCheck,
  },
];

const SHORT_TAB_LABELS: Record<string, string> = {
  'class-core-academic': 'Core & Academics',
  'class-assessment-attendance': 'Attendance & Exams',
  'class-finance-sms-system': 'Finance, SMS & System',
  'seq-login': '1. Login & Auth',
  'seq-student-registration': '2. Student Registration',
  'seq-attendance': '3. Attendance',
  'seq-exams': '4. Exams & Results',
  'seq-fees-payment': '5. Fee Payment',
  'seq-reports': '6. Reports',
  'act-login': '1. User Login',
  'act-student-admission': '2. Admission',
  'act-attendance': '3. Attendance',
  'act-exams': '4. Examinations',
  'act-fee-collection': '5. Fee Collection',
  'act-report-generation': '6. Report Generation',
};

const QUICK_LAUNCH_CARDS: Array<{
  section: DocSectionId;
  title: string;
  meta: string;
  summary: string;
}> = [
  {
    section: 'useCase',
    title: 'Use Case Diagram',
    meta: '5 Actors · 1 Diagram',
    summary: 'Admin, Teacher, Student, Parent, and Accountant permissions mapped from real routes.',
  },
  {
    section: 'classDiagram',
    title: 'Class Diagrams',
    meta: '18 Models · 3 Views',
    summary: 'MongoDB documents, embedded sub-schemas, ObjectId references, and cardinalities.',
  },
  {
    section: 'sequence',
    title: 'Sequence Diagrams',
    meta: '6 Core Flows',
    summary: 'Request/response traces from React SPA through JWT middleware to Mongoose models.',
  },
  {
    section: 'activity',
    title: 'Activity Diagrams',
    meta: '6 Workflows',
    summary: 'Decision nodes, anti-proxy QR checks, validation branches, and error recovery.',
  },
  {
    section: 'component',
    title: 'Component Diagram',
    meta: 'Full Stack Map',
    summary: 'Layered view of UI modules, API routes, background scheduler, DB, and SMS gateways.',
  },
  {
    section: 'deployment',
    title: 'Deployment Diagram',
    meta: 'Runtime Topology',
    summary: 'Browser, Render Web Service, optional Cloudflare Pages, and MongoDB Atlas.',
  },
  {
    section: 'mongodb',
    title: 'MongoDB Architecture',
    meta: '18 Collections · ER Map',
    summary: 'Field types, constraints, indexes, query patterns, and cross-collection matrix.',
  },
  {
    section: 'technical',
    title: 'Technical Docs',
    meta: '21 API Groups · RBAC',
    summary: 'Endpoint inventory, security controls, env variable names only, and backup scope.',
  },
  {
    section: 'analysis',
    title: 'System Analysis',
    meta: `${ARCHITECTURE_ASSESSMENT.length} Verified Findings`,
    summary: 'Prioritized improvements and non-destructive integration verification checklist.',
  },
];

interface SearchHit {
  key: string;
  kind: 'Diagram' | 'Collection' | 'Finding';
  title: string;
  subtitle: string;
  section: DocSectionId;
  diagramId?: string;
}

export function ArchitectureDocsPage() {
  const [activeSection, setActiveSection] = useState<DocSectionId>('overview');
  const [selectedDiagramIds, setSelectedDiagramIds] = useState<Record<string, string>>({
    classDiagram: 'class-core-academic',
    sequence: 'seq-login',
    activity: 'act-login',
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  // Close search popover when clicking outside
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const currentSectionMeta = useMemo(
    () => DOC_SECTIONS.find((s) => s.id === activeSection) ?? DOC_SECTIONS[0],
    [activeSection]
  );

  const sectionDiagrams = useMemo<UmlDiagramDefinition[]>(() => {
    if (
      activeSection === 'overview' ||
      activeSection === 'mongodb' ||
      activeSection === 'technical' ||
      activeSection === 'analysis'
    ) {
      return [];
    }
    return UML_DIAGRAMS.filter((d) => d.section === activeSection);
  }, [activeSection]);

  const activeDiagram = useMemo<UmlDiagramDefinition | null>(() => {
    if (sectionDiagrams.length === 0) return null;
    const preferred = selectedDiagramIds[activeSection];
    return sectionDiagrams.find((d) => d.id === preferred) ?? sectionDiagrams[0];
  }, [activeSection, sectionDiagrams, selectedDiagramIds]);

  const totalIndexes = useMemo(
    () => MONGO_COLLECTIONS.reduce((sum, col) => sum + col.indexes.length, 0),
    []
  );

  const totalEndpoints = useMemo(
    () => API_GROUPS.reduce((sum, grp) => sum + grp.endpoints.length, 0),
    []
  );

  const searchHits = useMemo<SearchHit[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: SearchHit[] = [];

    for (const d of UML_DIAGRAMS) {
      if (
        d.title.toLowerCase().includes(q) ||
        d.subtitle.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.verifiedSources.some((s) => s.toLowerCase().includes(q))
      ) {
        hits.push({
          key: `diag-${d.id}`,
          kind: 'Diagram',
          title: d.title,
          subtitle: d.subtitle,
          section: d.section,
          diagramId: d.id,
        });
      }
    }

    for (const c of MONGO_COLLECTIONS) {
      if (
        c.modelName.toLowerCase().includes(q) ||
        c.collectionName.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q) ||
        c.fields.some((f) => f.name.toLowerCase().includes(q))
      ) {
        hits.push({
          key: `col-${c.id}`,
          kind: 'Collection',
          title: c.modelName,
          subtitle: `${c.collectionName} · ${c.fields.length} fields`,
          section: 'mongodb',
        });
      }
    }

    for (const item of ARCHITECTURE_ASSESSMENT) {
      if (
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.evidence.toLowerCase().includes(q)
      ) {
        hits.push({
          key: `finding-${item.id}`,
          kind: 'Finding',
          title: item.title,
          subtitle: `${item.priority} priority · ${item.category}`,
          section: 'analysis',
        });
      }
    }

    return hits.slice(0, 12);
  }, [searchQuery]);

  const navigateToSection = (section: DocSectionId, diagramId?: string) => {
    setActiveSection(section);
    if (diagramId) {
      setSelectedDiagramIds((prev) => ({ ...prev, [section]: diagramId }));
    }
    setSearchOpen(false);
    setSearchQuery('');
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Global Documentation Search */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Admin Only · Verified Source Inspection
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            UML & Architecture Documentation
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Interactive UML diagrams, MongoDB schema maps, API/RBAC documentation, and engineering analysis derived directly from the live Dugsiga SMS codebase.
          </p>
        </div>

        {/* Global Search Input */}
        <div ref={searchBoxRef} className="relative w-full md:w-80 shrink-0 print:hidden">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchOpen(true);
            }}
            placeholder="Search diagrams, schemas, findings..."
            aria-label="Search UML diagrams and MongoDB schemas"
            className="w-full h-10 pl-10 pr-9 rounded-xl text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchOpen(false);
              }}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {searchOpen && searchQuery.trim().length > 0 && (
            <div className="absolute right-0 mt-2 w-full md:w-96 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-40 overflow-hidden">
              {searchHits.length === 0 ? (
                <div className="px-4 py-5 text-sm text-slate-500 dark:text-slate-400 text-center">
                  No matching diagrams, collections, or findings.
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                  {searchHits.map((hit) => (
                    <button
                      key={hit.key}
                      type="button"
                      onClick={() => navigateToSection(hit.section, hit.diagramId)}
                      className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {hit.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {hit.subtitle}
                        </div>
                      </div>
                      <span className="text-[11px] font-medium uppercase tracking-wide text-indigo-600 dark:text-indigo-400 whitespace-nowrap shrink-0 mt-0.5">
                        {hit.kind}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Split Workspace: Left Sticky Section Rail + Content Canvas */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Mobile Horizontal Tab Strip */}
        <nav
          aria-label="Documentation sections"
          className="lg:hidden w-full overflow-x-auto pb-1 -mx-1 px-1 print:hidden"
        >
          <div className="flex items-center gap-1.5 min-w-max">
            {DOC_SECTIONS.map((sec) => {
              const Icon = sec.icon;
              const isActive = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors border ${
                    isActive
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{sec.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Desktop Sticky Navigation Rail */}
        <aside className="hidden lg:block w-64 shrink-0 sticky top-20 print:hidden">
          <div className="glass-card rounded-2xl p-2.5 space-y-0.5">
            {DOC_SECTIONS.map((sec) => {
              const Icon = sec.icon;
              const isActive = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{sec.label}</span>
                  </span>
                  {sec.count !== undefined && (
                    <span
                      className={`text-xs tabular-nums shrink-0 ${
                        isActive
                          ? 'text-indigo-600 dark:text-indigo-300'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {sec.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Active Section Canvas */}
        <main className="flex-1 min-w-0 w-full space-y-6">
          {/* Active Section Heading (non-overview) */}
          {activeSection !== 'overview' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  {currentSectionMeta.label}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  {currentSectionMeta.description}
                </p>
              </div>
              {sectionDiagrams.length > 1 && (
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                  {sectionDiagrams.length} diagrams in this family
                </div>
              )}
            </div>
          )}

          {/* OVERVIEW */}
          {activeSection === 'overview' && (
            <div className="space-y-6">
              {/* 4-Metric Strip */}
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="glass-card rounded-2xl p-5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    MongoDB Collections
                  </div>
                  <div className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
                    {MONGO_COLLECTIONS.length}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                    {totalIndexes} documented indexes
                  </div>
                </div>

                <div className="glass-card rounded-2xl p-5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    API Route Modules
                  </div>
                  <div className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
                    27
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                    {totalEndpoints}+ mapped endpoints
                  </div>
                </div>

                <div className="glass-card rounded-2xl p-5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Verified Roles
                  </div>
                  <div className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
                    5
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
                    Admin, Teacher, Student, Parent, Accountant
                  </div>
                </div>

                <div className="glass-card rounded-2xl p-5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Interactive UML Views
                  </div>
                  <div className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
                    {UML_DIAGRAMS.length}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    SVG, PNG & PDF export
                  </div>
                </div>
              </div>

              {/* Verified Stack & Scope Statement */}
              <div className="glass-card rounded-2xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Verified System Architecture
                  </h2>
                  <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                    MongoDB Retained · Zero Migrations
                  </span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-4xl">
                  Dugsiga SMS runs as a TypeScript monorepo pairing a React 19 + Vite SPA with an Express 4 REST API backed by MongoDB Atlas via Mongoose 9. Authentication uses bcrypt-hashed passwords and in-memory 12-hour JWTs guarded by role-based middleware.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-200/70 dark:border-slate-800 text-sm">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Data & Auth Truth
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Parents reside in the <code className="text-indigo-600 dark:text-indigo-400">users</code> collection with <code className="text-indigo-600 dark:text-indigo-400">childrenRefs</code>. Subjects are embedded string arrays rather than a separate collection. No Super Admin role exists.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      External Integrations
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Fee reminders support optional Twilio, Africa&apos;s Talking, or SSRF-guarded webhooks with an outbox simulator fallback. No email provider or cloud object storage is configured.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Key Engineering Highlights
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      QR self-check-in locks one student per device using signed cookies. Reports aggregate client-side across 6 endpoints. Timetable models a 5-day Saturday–Wednesday school week.
                    </p>
                  </div>
                </div>
              </div>

              {/* Directory Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {QUICK_LAUNCH_CARDS.map((card) => (
                  <button
                    key={card.section}
                    type="button"
                    onClick={() => navigateToSection(card.section)}
                    className="glass-card rounded-2xl p-5 text-left hover:border-indigo-400/70 dark:hover:border-indigo-500/60 transition-colors group flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400 tabular-nums">
                        {card.meta}
                      </div>
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors">
                        {card.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {card.summary}
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      <span>Open section</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* UML DIAGRAM SECTIONS (Use Case, Class, Sequence, Activity, Component, Deployment) */}
          {activeDiagram && (
            <div className="space-y-5">
              {/* Sub-diagram Segmented Tabs */}
              {sectionDiagrams.length > 1 && (
                <div className="overflow-x-auto pb-1 -mx-1 px-1 print:hidden">
                  <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 min-w-max">
                    {sectionDiagrams.map((diag) => {
                      const isActive = diag.id === activeDiagram.id;
                      return (
                        <button
                          key={diag.id}
                          type="button"
                          onClick={() =>
                            setSelectedDiagramIds((prev) => ({
                              ...prev,
                              [activeSection]: diag.id,
                            }))
                          }
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                            isActive
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {SHORT_TAB_LABELS[diag.id] ?? diag.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <MermaidViewer diagram={activeDiagram} />

              {/* Compact non-blocking verification note under Class Diagram */}
              {activeSection === 'classDiagram' && (
                <div className="glass-card rounded-2xl p-5 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <ClipboardCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      MongoDB Notation Note:{' '}
                    </span>
                    ObjectId references connect separate collections at the application layer and are not SQL foreign keys. Embedded sub-documents (such as <code className="text-indigo-600 dark:text-indigo-400">Attendance.records[]</code>, <code className="text-indigo-600 dark:text-indigo-400">ExamResult.marks[]</code>, and <code className="text-indigo-600 dark:text-indigo-400">AcademicYear.terms[]</code>) live inside their parent document for atomic single-read performance.
                  </div>
                </div>
              )}
            </div>
          )}

          {/* MONGODB ARCHITECTURE */}
          {activeSection === 'mongodb' && <MongoDbDocsView />}

          {/* TECHNICAL DOCUMENTATION */}
          {activeSection === 'technical' && <TechnicalDocsView mode="technical" />}

          {/* SYSTEM ANALYSIS */}
          {activeSection === 'analysis' && <TechnicalDocsView mode="analysis" />}
        </main>
      </div>
    </div>
  );
}
