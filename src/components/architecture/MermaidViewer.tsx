import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Maximize2,
  Minimize2,
  Download,
  FileImage,
  Printer,
  Code2,
  Copy,
  Check,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import type { UmlDiagramDefinition } from '../../data/architecture/types';

interface MermaidViewerProps {
  diagram: UmlDiagramDefinition;
}

let mermaidModulePromise: Promise<typeof import('mermaid')> | null = null;
function loadMermaid() {
  if (!mermaidModulePromise) {
    mermaidModulePromise = import('mermaid');
  }
  return mermaidModulePromise;
}

export function MermaidViewer({ diagram }: MermaidViewerProps) {
  const { theme } = useTheme();
  const uniqueId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const renderCounterRef = useRef(0);
  const svgContainerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [rendering, setRendering] = useState<boolean>(true);
  const [renderError, setRenderError] = useState<string | null>(null);

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number; originX: number; originY: number } | null>(null);

  const [fullscreen, setFullscreen] = useState<boolean>(false);
  const [showSource, setShowSource] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  // Reset pan/zoom when diagram changes
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [diagram.id]);

  // Close fullscreen on Escape
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  // Render Mermaid diagram securely with theme sync
  useEffect(() => {
    let cancelled = false;
    setRendering(true);
    setRenderError(null);

    const run = async () => {
      try {
        const mod = await loadMermaid();
        const mermaid = mod.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: theme === 'dark' ? 'dark' : 'default',
          fontFamily: "'DM Sans', system-ui, -apple-system, sans-serif",
          flowchart: {
            useMaxWidth: false,
            curve: 'basis',
            padding: 18,
          },
          sequence: {
            useMaxWidth: false,
            diagramMarginX: 32,
            diagramMarginY: 16,
            actorMargin: 48,
            messageMargin: 32,
            mirrorActors: false,
          },
          er: {
            useMaxWidth: false,
          },
          themeVariables:
            theme === 'dark'
              ? {
                  darkMode: true,
                  background: '#0f172a',
                  primaryColor: '#1e293b',
                  primaryTextColor: '#f1f5f9',
                  primaryBorderColor: '#6366f1',
                  lineColor: '#94a3b8',
                  secondaryColor: '#1e1b4b',
                  tertiaryColor: '#0f172a',
                  noteBkgColor: '#1e293b',
                  noteTextColor: '#e2e8f0',
                  actorBkg: '#1e293b',
                  actorBorder: '#6366f1',
                  actorTextColor: '#f1f5f9',
                }
              : {
                  background: '#ffffff',
                  primaryColor: '#eef2ff',
                  primaryTextColor: '#0f172a',
                  primaryBorderColor: '#4f46e5',
                  lineColor: '#475569',
                  secondaryColor: '#f8fafc',
                  tertiaryColor: '#f1f5f9',
                  noteBkgColor: '#f8fafc',
                  noteTextColor: '#0f172a',
                  actorBkg: '#eef2ff',
                  actorBorder: '#4f46e5',
                  actorTextColor: '#0f172a',
                },
        });

        renderCounterRef.current += 1;
        const elementId = `mermaid-${uniqueId}-${renderCounterRef.current}`;
        const { svg } = await mermaid.render(elementId, diagram.mermaidCode);
        if (!cancelled) {
          setSvgMarkup(svg);
          setRendering(false);
        }
      } catch (err) {
        if (!cancelled) {
          setRenderError(err instanceof Error ? err.message : 'Unable to render diagram.');
          setRendering(false);
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [diagram.mermaidCode, theme, uniqueId]);

  // Inject Mermaid's strict-sanitized SVG into container safely
  useEffect(() => {
    const el = svgContainerRef.current;
    if (!el) return;
    if (!svgMarkup) {
      el.replaceChildren();
      return;
    }
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (svgEl) {
      svgEl.style.maxWidth = 'none';
      svgEl.style.height = 'auto';
      el.replaceChildren(document.importNode(svgEl, true));
    } else {
      el.replaceChildren();
    }
  }, [svgMarkup]);

  const handleZoomIn = useCallback(() => {
    setZoom((z) => Math.min(3, Math.round((z + 0.2) * 100) / 100));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom((z) => Math.max(0.35, Math.round((z - 0.2) * 100) / 100));
  }, []);

  const handleReset = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    setZoom((z) => Math.min(3, Math.max(0.35, Math.round((z + delta) * 100) / 100)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      originX: pan.x,
      originY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    setPan({
      x: dragStartRef.current.originX + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.originY + (e.clientY - dragStartRef.current.y),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    setDragging(false);
    dragStartRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleDownloadSvg = () => {
    const svgEl = svgContainerRef.current?.querySelector('svg');
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgEl);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${diagram.id}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = () => {
    const svgEl = svgContainerRef.current?.querySelector('svg');
    if (!svgEl) return;
    const rect = svgEl.getBoundingClientRect();
    const viewBox = svgEl.viewBox?.baseVal;
    const width = Math.max(600, Math.round(viewBox?.width || rect.width || 1200));
    const height = Math.max(400, Math.round(viewBox?.height || rect.height || 800));
    const scale = 2;

    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(clone);
    const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = theme === 'dark' ? '#0f172a' : '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${diagram.id}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 'image/png');
    };
    img.src = svgDataUrl;
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleCopySource = async () => {
    try {
      await navigator.clipboard.writeText(diagram.mermaidCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const wrapperClass = fullscreen
    ? 'fixed inset-0 z-50 bg-slate-50 dark:bg-slate-950 flex flex-col p-4 sm:p-6 overflow-hidden'
    : 'glass-card rounded-2xl overflow-hidden flex flex-col print-container';

  return (
    <div className={wrapperClass}>
      {/* Diagram Header */}
      <div className="px-5 py-4 border-b border-slate-200/70 dark:border-slate-800/80 flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white tracking-tight">
            {diagram.title}
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
            {diagram.subtitle}
          </p>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
            {diagram.verifiedSources.join(' · ')}
          </div>
        </div>

        {/* Viewer Controls */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0 no-print">
          <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/80 p-0.5">
            <button
              type="button"
              onClick={handleZoomOut}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Zoom out"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 min-w-[46px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={handleZoomIn}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Zoom in"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Reset view"
              aria-label="Reset view"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadSvg}
            disabled={!svgMarkup}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/80 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>SVG</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={!svgMarkup}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/80 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <FileImage className="w-3.5 h-3.5" />
            <span>PNG</span>
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/80 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSource((s) => !s)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              showSource
                ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                : 'border-slate-200 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Source</span>
          </button>

          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
            title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Interactive Pan & Zoom Canvas */}
      <div
        ref={stageRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative bg-white/95 dark:bg-slate-950/90 overflow-hidden select-none print:overflow-visible ${
          fullscreen ? 'flex-1 min-h-0' : 'h-[480px] sm:h-[560px]'
        } ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        {rendering && (
          <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400 bg-white/70 dark:bg-slate-950/70 z-10">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
            <span>Rendering UML diagram...</span>
          </div>
        )}

        {renderError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center z-10">
            <AlertCircle className="w-6 h-6 text-rose-500" />
            <div className="text-sm font-semibold text-rose-700 dark:text-rose-300">
              Diagram rendering failed
            </div>
            <p className="text-xs font-mono text-slate-600 dark:text-slate-400 max-w-lg break-words">
              {renderError}
            </p>
          </div>
        )}

        <div
          className="w-full h-full flex items-center justify-center p-6 origin-center print:transform-none"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transition: dragging ? 'none' : 'transform 120ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <div ref={svgContainerRef} className="inline-block" />
        </div>

        <div className="absolute bottom-3 right-3 text-[11px] font-mono text-slate-400 dark:text-slate-500 pointer-events-none no-print">
          Drag to pan · Ctrl/⌘ + scroll to zoom
        </div>
      </div>

      {/* Collapsible Source Panel */}
      {showSource && (
        <div className="border-t border-slate-200/70 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/85 p-4 no-print">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Mermaid Diagram Source
            </span>
            <button
              type="button"
              onClick={() => void handleCopySource()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="text-xs font-mono text-slate-700 dark:text-slate-300 overflow-x-auto max-h-64 p-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 leading-relaxed">
            {diagram.mermaidCode}
          </pre>
        </div>
      )}

      {/* Relationship Legend & Architectural Notes */}
      {!fullscreen && (
        <div className="px-5 py-4 border-t border-slate-200/70 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/40 space-y-4">
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-4xl">
            {diagram.description}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Notation Legend
              </div>
              <ul className="space-y-1">
                {diagram.legend.map((item) => (
                  <li key={item.label} className="text-xs text-slate-600 dark:text-slate-300 flex items-baseline gap-2">
                    <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                      {item.symbol}
                    </span>
                    <span>
                      <strong className="text-slate-800 dark:text-slate-100">{item.label}:</strong>{' '}
                      {item.meaning}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Key Architecture Facts
              </div>
              <ul className="space-y-1 list-disc list-inside text-xs text-slate-600 dark:text-slate-300">
                {diagram.highlights.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
