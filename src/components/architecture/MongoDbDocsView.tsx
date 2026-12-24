import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Database, Search } from 'lucide-react';
import { MONGO_COLLECTIONS } from '../../data/architecture/mongoSchemaDocs';
import { ER_OVERVIEW_DIAGRAM } from '../../data/architecture/umlDiagrams';
import type { CollectionDomain } from '../../data/architecture/types';
import { MermaidViewer } from './MermaidViewer';

const DOMAIN_FILTERS: Array<{ id: 'all' | CollectionDomain; label: string }> = [
  { id: 'all', label: 'All (18)' },
  { id: 'core', label: 'Core & Auth' },
  { id: 'academics', label: 'Academics' },
  { id: 'assessment', label: 'Assessment' },
  { id: 'finance', label: 'Finance & SMS' },
  { id: 'operations', label: 'Operations' },
];

export function MongoDbDocsView() {
  const [domain, setDomain] = useState<'all' | CollectionDomain>('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string>('student');
  const [showMap, setShowMap] = useState(true);

  const filteredCollections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MONGO_COLLECTIONS.filter((col) => {
      if (domain !== 'all' && col.domain !== domain) return false;
      if (!q) return true;
      return (
        col.modelName.toLowerCase().includes(q) ||
        col.collectionName.toLowerCase().includes(q) ||
        col.summary.toLowerCase().includes(q) ||
        col.fields.some((f) => f.name.toLowerCase().includes(q) || (f.target || '').toLowerCase().includes(q))
      );
    });
  }, [domain, query]);

  const relationshipRows = useMemo(() => {
    return MONGO_COLLECTIONS.flatMap((col) =>
      col.relationships.map((rel) => ({
        from: col.modelName,
        field: rel.field,
        to: rel.target,
        kind: rel.kind,
        cardinality: rel.cardinality,
        notes: rel.notes,
      }))
    );
  }, []);

  const totalIndexes = useMemo(
    () => MONGO_COLLECTIONS.reduce((sum, c) => sum + c.indexes.length, 0),
    []
  );
  const embeddedCollections = useMemo(
    () => MONGO_COLLECTIONS.filter((c) => c.embeddedStructures.length > 0).length,
    []
  );

  return (
    <div className="space-y-6">
      {/* Architecture Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Collections</div>
          <div className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {MONGO_COLLECTIONS.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">MongoDB Atlas · Mongoose 9</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Embedded Subdocuments</div>
          <div className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {embeddedCollections}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Atomic nested arrays</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">ObjectId Relationships</div>
          <div className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {relationshipRows.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Cross-collection refs</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Declared Indexes</div>
          <div className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {totalIndexes}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Unique & compound</div>
        </div>
      </div>

      {/* Collapsible Visual ER Overview */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Visual Collection Relationship Map
          </h2>
          <button
            type="button"
            onClick={() => setShowMap((v) => !v)}
            className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
          >
            {showMap ? 'Hide map' : 'Show map'}
          </button>
        </div>
        {showMap && <MermaidViewer diagram={ER_OVERVIEW_DIAGRAM} />}
      </div>

      {/* Important NoSQL Accuracy Notes */}
      <div className="glass-card rounded-2xl p-5 space-y-2">
        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
          Verified NoSQL Modeling Decisions
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
          <div>
            <strong className="text-slate-900 dark:text-white block mb-1">No Separate Parent Collection</strong>
            Parent accounts are stored inside <span className="font-mono">users</span> with{' '}
            <span className="font-mono">role: &quot;parent&quot;</span> and an array of{' '}
            <span className="font-mono">childrenRefs</span> ObjectIds referencing Students.
          </div>
          <div>
            <strong className="text-slate-900 dark:text-white block mb-1">Embedded Subject Strings</strong>
            There is no <span className="font-mono">subjects</span> collection. Subject names are embedded inside{' '}
            <span className="font-mono">Classroom.subjects</span> and referenced as strings across schedules and marks.
          </div>
          <div>
            <strong className="text-slate-900 dark:text-white block mb-1">Not SQL Foreign Keys</strong>
            <span className="font-mono">ObjectId</span> refs are application-level links populated with Mongoose{' '}
            <span className="font-mono">.populate()</span>; MongoDB does not enforce cascading SQL foreign key constraints.
          </div>
        </div>
      </div>

      {/* Collection Explorer Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white/75 dark:bg-slate-900/75 border border-slate-200/80 dark:border-slate-800 overflow-x-auto">
          {DOMAIN_FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setDomain(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                domain === item.id
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter collections or fields..."
            className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-white/85 dark:bg-slate-900/85 border border-slate-200/90 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* Expandable Collection Schemas */}
      <div className="space-y-3">
        {filteredCollections.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No MongoDB collections match your current filter.
          </div>
        ) : (
          filteredCollections.map((col) => {
            const isOpen = expandedId === col.id;
            return (
              <div key={col.id} className="glass-card rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? '' : col.id)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-white/40 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Database className="w-4 h-4 text-indigo-500 shrink-0 mt-1" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="font-display font-bold text-sm text-slate-900 dark:text-white">
                          {col.modelName}
                        </span>
                        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {col.collectionName}
                        </span>
                        <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {col.sourceFile}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                        {col.summary}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 text-xs font-mono text-slate-500 dark:text-slate-400">
                    <span className="hidden sm:inline tabular-nums">
                      {col.fields.length} fields · {col.indexes.length} idx
                    </span>
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="px-5 pb-5 pt-2 border-t border-slate-200/60 dark:border-slate-800/80 space-y-5">
                    {/* Fields Table */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                            <th className="py-2 pr-4 font-semibold">Field</th>
                            <th className="py-2 pr-4 font-semibold">Type</th>
                            <th className="py-2 pr-4 font-semibold">Required</th>
                            <th className="py-2 pr-4 font-semibold">Default</th>
                            <th className="py-2 font-semibold">Relation / Notes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/60">
                          {col.fields.map((f) => (
                            <tr key={f.name} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                              <td className="py-2 pr-4 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                {f.name}
                              </td>
                              <td className="py-2 pr-4 font-mono text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                                {f.type}
                              </td>
                              <td className="py-2 pr-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                {f.required ? 'Yes' : 'Optional'}
                              </td>
                              <td className="py-2 pr-4 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                {f.defaultValue || '—'}
                              </td>
                              <td className="py-2 text-slate-600 dark:text-slate-300">
                                {f.target ? `Ref → ${f.target}` : f.notes || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Embedded Documents */}
                    {col.embeddedStructures.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          Embedded Subdocument Structures
                        </div>
                        {col.embeddedStructures.map((emb) => (
                          <div key={emb.name} className="text-xs text-slate-600 dark:text-slate-300">
                            <span className="font-mono font-semibold text-slate-900 dark:text-white">{emb.name}</span>
                            <span className="mx-1.5 text-slate-400">·</span>
                            <span>{emb.description}</span>
                            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              Fields: {emb.fields.join(', ')}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Indexes & Notes */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200/50 dark:border-slate-800/60 text-xs">
                      <div className="space-y-1.5">
                        <div className="font-semibold text-slate-700 dark:text-slate-200">Indexes & Constraints</div>
                        <ul className="space-y-1">
                          {col.indexes.map((idx) => (
                            <li key={idx.keys} className="text-slate-600 dark:text-slate-300">
                              <span className="font-mono text-indigo-600 dark:text-indigo-400">{idx.keys}</span>
                              {idx.unique && (
                                <span className="ml-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                                  (unique)
                                </span>
                              )}
                              <span className="block text-[11px] text-slate-500 dark:text-slate-400">{idx.purpose}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="space-y-2">
                        <div>
                          <div className="font-semibold text-slate-700 dark:text-slate-200 mb-1">Query Patterns</div>
                          <ul className="list-disc list-inside text-slate-600 dark:text-slate-300 space-y-0.5">
                            {col.queryPatterns.map((qp) => (
                              <li key={qp}>{qp}</li>
                            ))}
                          </ul>
                        </div>
                        <div>
                          <div className="font-semibold text-slate-700 dark:text-slate-200 mb-0.5">Performance Note</div>
                          <p className="text-slate-600 dark:text-slate-300">{col.performanceNotes}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Cross-Collection Relationship Matrix */}
      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/70 dark:border-slate-800/80">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Collection Relationship Matrix ({relationshipRows.length} References)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-5 font-semibold">Source Model</th>
                <th className="py-2.5 pr-4 font-semibold">Field</th>
                <th className="py-2.5 pr-4 font-semibold">Target</th>
                <th className="py-2.5 pr-4 font-semibold">Cardinality</th>
                <th className="py-2.5 px-5 font-semibold">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/60">
              {relationshipRows.map((row, idx) => (
                <tr key={`${row.from}-${row.field}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                  <td className="py-2 px-5 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">{row.from}</td>
                  <td className="py-2 pr-4 font-mono text-indigo-600 dark:text-indigo-400 whitespace-nowrap">{row.field}</td>
                  <td className="py-2 pr-4 font-mono text-slate-800 dark:text-slate-200 whitespace-nowrap">{row.to}</td>
                  <td className="py-2 pr-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">{row.cardinality}</td>
                  <td className="py-2 px-5 text-slate-600 dark:text-slate-300">{row.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
