import React, { useMemo, useState } from 'react';
import {
  Activity,
  Boxes,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Layers,
  Search,
  Server,
  Users,
  X,
} from 'lucide-react';
import { ER_OVERVIEW_DIAGRAM, UML_DIAGRAMS } from '../data/architecture/umlDiagrams';
import type { UmlDiagramDefinition, UmlSectionId } from '../data/architecture/types';
import { UmlCanvas } from '../components/architecture/UmlCanvas';

interface CategoryConfig {
  id: UmlSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CATEGORIES: CategoryConfig[] = [
  { id: 'useCase', label: 'Use Case Diagram', icon: Users },
  { id: 'classDiagram', label: 'Class Diagram', icon: Boxes },
  { id: 'sequence', label: 'Sequence Diagram', icon: GitBranch },
  { id: 'activity', label: 'Activity Diagram', icon: Activity },
  { id: 'component', label: 'Component Diagram', icon: Layers },
  { id: 'deployment', label: 'Deployment Diagram', icon: Server },
];

const SHORT_ITEM_LABELS: Record<string, string> = {
  'use-case-complete': 'All Actors & Modules',
  'class-core-academic': 'Core Auth & Academics',
  'class-assessment-attendance': 'Attendance & Exams',
  'class-finance-sms-system': 'Finance, SMS & Config',
  'mongo-er-overview': 'All 18 Collections Map',
  'seq-login': '1. Login & Auth',
  'seq-student-registration': '2. Student Registration',
  'seq-attendance': '3. Student Attendance',
  'seq-exams': '4. Exams & Results',
  'seq-fees-payment': '5. Fee Payment & Receipt',
  'seq-reports': '6. Report Generation',
  'act-login': '1. User Login',
  'act-student-admission': '2. Student Admission',
  'act-attendance': '3. Attendance Recording',
  'act-exams': '4. Examination Process',
  'act-fee-collection': '5. Fee Collection',
  'act-report-generation': '6. Report Generation',
  'comp-architecture': 'Software Architecture',
  'deploy-infrastructure': 'Hosting & Runtime',
};

const ALL_DIAGRAMS: UmlDiagramDefinition[] = [...UML_DIAGRAMS, ER_OVERVIEW_DIAGRAM];

export function UmlWorkspacePage() {
  const [selectedId, setSelectedId] = useState<string>('use-case-complete');
  const [query, setQuery] = useState<string>('');
  const [expandedGroups, setExpandedGroups] = useState<Record<UmlSectionId, boolean>>({
    useCase: true,
    classDiagram: true,
    sequence: true,
    activity: true,
    component: true,
    deployment: true,
  });

  const activeDiagram = useMemo(
    () => ALL_DIAGRAMS.find((d) => d.id === selectedId) ?? ALL_DIAGRAMS[0],
    [selectedId]
  );

  const groupedDiagrams = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATEGORIES.map((cat) => {
      const items = ALL_DIAGRAMS.filter((d) => {
        if (d.section !== cat.id) return false;
        if (!q) return true;
        const shortLabel = (SHORT_ITEM_LABELS[d.id] || '').toLowerCase();
        return (
          shortLabel.includes(q) ||
          d.title.toLowerCase().includes(q) ||
          cat.label.toLowerCase().includes(q)
        );
      });
      return { ...cat, items };
    }).filter((g) => g.items.length > 0);
  }, [query]);

  const toggleGroup = (id: UmlSectionId) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="flex flex-col lg:flex-row gap-4 lg:h-[calc(100vh-8.25rem)] lg:min-h-[580px] print:block print:h-auto">
      {/* Mobile Compact Horizontal Diagram Picker */}
      <div className="lg:hidden overflow-x-auto pb-1 no-print">
        <div className="flex items-center gap-1.5 min-w-max">
          {ALL_DIAGRAMS.map((diag) => {
            const active = diag.id === activeDiagram.id;
            return (
              <button
                key={diag.id}
                type="button"
                onClick={() => setSelectedId(diag.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {SHORT_ITEM_LABELS[diag.id] ?? diag.title}
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop Diagram Navigator Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col glass-card rounded-2xl overflow-hidden no-print">
        <div className="p-3 border-b border-slate-200/80 dark:border-slate-800">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter diagrams..."
              aria-label="Filter UML diagrams"
              className="w-full h-9 pl-8 pr-8 rounded-xl text-xs bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label="Clear filter"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-2 space-y-1" aria-label="UML diagram list">
          {groupedDiagrams.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching diagrams
            </div>
          ) : (
            groupedDiagrams.map((group) => {
              const Icon = group.icon;
              const isSingle = group.items.length === 1 && !query.trim();
              const isOpen = expandedGroups[group.id] || Boolean(query.trim());

              if (isSingle) {
                const onlyItem = group.items[0];
                const isActive = selectedId === onlyItem.id;
                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => setSelectedId(onlyItem.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors text-left ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{group.label}</span>
                  </button>
                );
              }

              return (
                <div key={group.id} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span className="truncate">{group.label}</span>
                    </span>
                    <span className="flex items-center gap-1 shrink-0 text-slate-400 tabular-nums">
                      <span>{group.items.length}</span>
                      {isOpen ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="pl-3 space-y-0.5">
                      {group.items.map((item) => {
                        const isActive = selectedId === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedId(item.id)}
                            className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium transition-colors truncate ${
                              isActive
                                ? 'bg-indigo-600 text-white shadow-sm'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {SHORT_ITEM_LABELS[item.id] ?? item.title}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </nav>

        <div className="px-3.5 py-2.5 border-t border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between tabular-nums">
          <span>6 UML Types</span>
          <span>{ALL_DIAGRAMS.length} Diagrams</span>
        </div>
      </aside>

      {/* Main Interactive Visual Canvas */}
      <section className="flex-1 min-w-0 h-[560px] sm:h-[620px] lg:h-full print:h-auto">
        <UmlCanvas diagram={activeDiagram} />
      </section>
    </div>
  );
}
