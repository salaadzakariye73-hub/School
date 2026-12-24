import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  Scan,
  RotateCcw,
  Download,
  FileImage,
  FileText,
  BookOpen,
  X,
  Loader2,
  AlertCircle,
  Check,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import type { UmlDiagramDefinition } from '../../data/architecture/types';

interface UmlCanvasProps {
  diagram: UmlDiagramDefinition;
}

const MIN_ZOOM = 0.15;
const MAX_ZOOM = 4;

let mermaidModulePromise: Promise<typeof import('mermaid')> | null = null;
function loadMermaid() {
  if (!mermaidModulePromise) {
    mermaidModulePromise = import('mermaid');
  }
  return mermaidModulePromise;
}

function getSvgNaturalSize(svgEl: SVGSVGElement): { width: number; height: number } {
  const vb = svgEl.viewBox?.baseVal;
  if (vb && vb.width > 0 && vb.height > 0) {
    return { width: vb.width, height: vb.height };
  }
  const attrW = parseFloat(svgEl.getAttribute('width') || '');
  const attrH = parseFloat(svgEl.getAttribute('height') || '');
  if (Number.isFinite(attrW) && Number.isFinite(attrH) && attrW > 0 && attrH > 0) {
    return { width: attrW, height: attrH };
  }
  try {
    const bbox = svgEl.getBBox();
    if (bbox.width > 0 && bbox.height > 0) {
      return { width: bbox.width, height: bbox.height };
    }
  } catch {
    // ignore bbox failures before layout
  }
  const rect = svgEl.getBoundingClientRect();
  return {
    width: Math.max(400, rect.width || 1000),
    height: Math.max(300, rect.height || 680),
  };
}

function buildStandaloneSvg(svgEl: SVGSVGElement, bgColor: string): { markup: string; width: number; height: number } {
  const { width, height } = getSvgNaturalSize(svgEl);
  const pad = 28;
  const outW = Math.ceil(width + pad * 2);
  const outH = Math.ceil(height + pad * 2);

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(outW));
  clone.setAttribute('height', String(outH));
  clone.setAttribute('viewBox', `${-pad} ${-pad} ${outW} ${outH}`);
  clone.style.maxWidth = 'none';
  clone.style.backgroundColor = bgColor;

  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  rect.setAttribute('x', String(-pad));
  rect.setAttribute('y', String(-pad));
  rect.setAttribute('width', String(outW));
  rect.setAttribute('height', String(outH));
  rect.setAttribute('fill', bgColor);
  clone.insertBefore(rect, clone.firstChild);

  const serializer = new XMLSerializer();
  return { markup: serializer.serializeToString(clone), width: outW, height: outH };
}

export function UmlCanvas({ diagram }: UmlCanvasProps) {
  const { theme } = useTheme();
  const uniqueId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const renderCounterRef = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const svgContainerRef = useRef<HTMLDivElement>(null);
  const printSvgRef = useRef<HTMLDivElement>(null);

  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [rendering, setRendering] = useState<boolean>(true);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [renderKey, setRenderKey] = useState<number>(0);

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number; originX: number; originY: number } | null>(null);

  const [fullscreen, setFullscreen] = useState<boolean>(false);
  const [showLegend, setShowLegend] = useState<boolean>(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const bgHex = theme === 'dark' ? '#0b1120' : '#ffffff';

  const fitToScreen = useCallback(() => {
    const stage = stageRef.current;
    const svgEl = svgContainerRef.current?.querySelector('svg');
    if (!stage || !svgEl) return;

    const stageW = stage.clientWidth;
    const stageH = stage.clientHeight;
    if (stageW <= 0 || stageH <= 0) return;

    const { width: svgW, height: svgH } = getSvgNaturalSize(svgEl);
    if (svgW <= 0 || svgH <= 0) return;

    const padding = 56;
    const scaleX = (stageW - padding) / svgW;
    const scaleY = (stageH - padding) / svgH;
    const nextZoom = Math.min(1.25, Math.max(MIN_ZOOM, Math.min(scaleX, scaleY)));

    setZoom(Math.round(nextZoom * 100) / 100);
    setPan({ x: 0, y: 0 });
  }, []);

  const zoomBy = useCallback((delta: number) => {
    setZoom((prev) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round((prev + delta) * 100) / 100)));
  }, []);

  const resetZoom = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const flashStatus = useCallback((msg: string) => {
    setExportStatus(msg);
    window.setTimeout(() => {
      setExportStatus((cur) => (cur === msg ? null : cur));
    }, 1800);
  }, []);

  // Close legend popover when switching diagrams
  useEffect(() => {
    setShowLegend(false);
  }, [diagram.id]);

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
            nodeSpacing: 46,
            rankSpacing: 54,
          },
          sequence: {
            useMaxWidth: false,
            diagramMarginX: 32,
            diagramMarginY: 16,
            actorMargin: 52,
            messageMargin: 32,
            mirrorActors: false,
          },
          class: {
            useMaxWidth: false,
            padding: 14,
          },
          er: {
            useMaxWidth: false,
          },
          themeVariables:
            theme === 'dark'
              ? {
                  darkMode: true,
                  background: '#0b1120',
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
        const elementId = `uml-${uniqueId}-${renderCounterRef.current}`;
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
  }, [diagram.mermaidCode, theme, uniqueId, renderKey]);

  // Inject strict-sanitized SVG into live stage and print mirror, then fit cleanly
  useEffect(() => {
    const el = svgContainerRef.current;
    const printEl = printSvgRef.current;
    if (!el) return;

    if (!svgMarkup) {
      el.replaceChildren();
      if (printEl) printEl.replaceChildren();
      return;
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (svgEl) {
      const { width, height } = getSvgNaturalSize(svgEl);
      svgEl.setAttribute('width', String(width));
      svgEl.setAttribute('height', String(height));
      svgEl.style.maxWidth = 'none';
      svgEl.style.height = 'auto';
      svgEl.style.display = 'block';

      el.replaceChildren(document.importNode(svgEl, true));

      if (printEl) {
        const printClone = document.importNode(svgEl, true) as SVGSVGElement;
        printClone.style.maxWidth = '100%';
        printClone.style.maxHeight = '175mm';
        printClone.style.width = 'auto';
        printClone.style.height = 'auto';
        printClone.style.margin = '0 auto';
        printEl.replaceChildren(printClone);
      }

      requestAnimationFrame(() => {
        fitToScreen();
      });
    } else {
      el.replaceChildren();
      if (printEl) printEl.replaceChildren();
    }
  }, [svgMarkup, fitToScreen]);

  // Re-fit when toggling fullscreen
  useEffect(() => {
    if (!svgMarkup) return;
    const id = window.setTimeout(() => {
      fitToScreen();
    }, 60);
    return () => window.clearTimeout(id);
  }, [fullscreen, svgMarkup, fitToScreen]);

  // Non-passive wheel zoom so page does not scroll while zooming diagram
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      setZoom((prev) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(prev * factor * 100) / 100)));
    };

    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.key === 'Escape' && fullscreen) {
        setFullscreen(false);
      } else if (e.key === '+' || e.key === '=') {
        zoomBy(0.2);
      } else if (e.key === '-') {
        zoomBy(-0.2);
      } else if (e.key === '0') {
        fitToScreen();
      } else if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        setFullscreen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreen, zoomBy, fitToScreen]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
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

  const handleExportSvg = () => {
    const svgEl = svgContainerRef.current?.querySelector('svg');
    if (!svgEl) return;
    const { markup } = buildStandaloneSvg(svgEl, bgHex);
    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${diagram.id}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    flashStatus('SVG exported');
  };

  const handleExportPng = () => {
    const svgEl = svgContainerRef.current?.querySelector('svg');
    if (!svgEl) return;
    const { markup, width, height } = buildStandaloneSvg(svgEl, bgHex);
    const maxDim = 4096;
    const scale = Math.min(2, maxDim / Math.max(width, height));
    const canvasW = Math.max(1, Math.round(width * scale));
    const canvasH = Math.max(1, Math.round(height * scale));
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;

    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvasW;
        canvas.height = canvasH;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = bgHex;
        ctx.fillRect(0, 0, canvasW, canvasH);
        ctx.drawImage(img, 0, 0, canvasW, canvasH);
        canvas.toBlob((blob) => {
          if (!blob) {
            flashStatus('PNG export failed');
            return;
          }
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${diagram.id}.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          flashStatus('PNG exported');
        }, 'image/png');
      } catch {
        flashStatus('PNG export failed');
      }
    };
    img.onerror = () => {
      flashStatus('PNG export failed');
    };
    img.src = dataUrl;
  };

  const handleExportPdf = () => {
    window.print();
  };

  const containerClass = fullscreen
    ? 'fixed inset-0 z-50 bg-slate-50 dark:bg-slate-950 flex flex-col overflow-hidden print:hidden'
    : 'glass-card rounded-2xl overflow-hidden flex flex-col h-full min-h-[540px] print:hidden';

  return (
    <>
      <div className={containerClass}>
        {/* Single-Row Interactive Canvas Toolbar */}
        <div className="px-4 py-2.5 border-b border-slate-200/80 dark:border-slate-800 bg-white/85 dark:bg-slate-900/90 flex items-center justify-between gap-3 overflow-x-auto no-print">
          <div className="min-w-0 shrink">
            <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {diagram.title}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Zoom Controls */}
            <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/90 dark:bg-slate-800/70 p-0.5">
              <button
                type="button"
                onClick={() => zoomBy(-0.2)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
                title="Zoom out (-)"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 min-w-[46px] text-center select-none">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => zoomBy(0.2)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
                title="Zoom in (+)"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>

            {/* Fit to Screen & Reset 100% */}
            <button
              type="button"
              onClick={fitToScreen}
              disabled={!svgMarkup}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-45 whitespace-nowrap shrink-0"
              title="Fit diagram to screen (0)"
            >
              <Scan className="w-3.5 h-3.5" />
              <span>Fit</span>
            </button>

            <button
              type="button"
              onClick={resetZoom}
              disabled={!svgMarkup}
              className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-45 shrink-0"
              title="Reset zoom to 100%"
              aria-label="Reset zoom to 100%"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />

            {/* Export Controls */}
            <button
              type="button"
              onClick={handleExportPng}
              disabled={!svgMarkup}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-45 whitespace-nowrap shrink-0"
              title="Export as PNG image"
            >
              <FileImage className="w-3.5 h-3.5" />
              <span>PNG</span>
            </button>

            <button
              type="button"
              onClick={handleExportSvg}
              disabled={!svgMarkup}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-45 whitespace-nowrap shrink-0"
              title="Export as vector SVG"
            >
              <Download className="w-3.5 h-3.5" />
              <span>SVG</span>
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={!svgMarkup}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-45 whitespace-nowrap shrink-0"
              title="Print / Save as PDF"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>

            <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />

            {/* Fullscreen Toggle */}
            <button
              type="button"
              onClick={() => setFullscreen((f) => !f)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                fullscreen
                  ? 'border-indigo-500 bg-indigo-600 text-white hover:bg-indigo-700'
                  : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
              title={fullscreen ? 'Exit full screen (Esc)' : 'Full screen (F)'}
              aria-label={fullscreen ? 'Exit full screen' : 'Full screen'}
            >
              {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{fullscreen ? 'Exit' : 'Fullscreen'}</span>
            </button>
          </div>
        </div>

        {/* Full-Height Interactive Dot-Grid Canvas */}
        <div
          ref={stageRef}
          onDoubleClick={fitToScreen}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`relative flex-1 min-h-0 overflow-hidden select-none uml-dot-grid touch-none ${
            dragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {rendering && (
            <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-slate-600 dark:text-slate-300 bg-white/75 dark:bg-slate-950/75 backdrop-blur-xs z-20">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
              <span>Rendering diagram...</span>
            </div>
          )}

          {renderError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center z-20 bg-white/90 dark:bg-slate-950/90">
              <AlertCircle className="w-6 h-6 text-rose-500" />
              <div className="text-sm font-semibold text-rose-700 dark:text-rose-300">
                Could not render this diagram
              </div>
              <p className="text-xs font-mono text-slate-600 dark:text-slate-400 max-w-md break-words">
                {renderError}
              </p>
              <button
                type="button"
                onClick={() => setRenderKey((k) => k + 1)}
                className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700"
              >
                Retry
              </button>
            </div>
          )}

          {/* Transformed Diagram Plane */}
          <div className="w-full h-full flex items-center justify-center">
            <div
              className="origin-center will-change-transform"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transition: dragging ? 'none' : 'transform 140ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <div ref={svgContainerRef} className="inline-block" />
            </div>
          </div>

          {/* Floating Compact Legend Toggle (Closed by default) */}
          {diagram.legend.length > 0 && (
            <div className="absolute bottom-3 left-3 z-10 no-print">
              {showLegend ? (
                <div className="w-72 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700/80 shadow-lg p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Notation Legend
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowLegend(false)}
                      className="p-0.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      aria-label="Close legend"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {diagram.legend.map((item) => (
                      <div key={item.label} className="text-xs flex items-baseline gap-2 leading-snug">
                        <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                          {item.symbol}
                        </span>
                        <span className="text-slate-600 dark:text-slate-300">
                          <strong className="text-slate-800 dark:text-slate-100">{item.label}</strong>
                          {' — '}
                          {item.meaning}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowLegend(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-700/80 shadow-sm text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
                >
                  <BookOpen className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Legend</span>
                </button>
              )}
            </div>
          )}

          {/* Export Confirmation Toast */}
          {exportStatus && (
            <div className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-medium shadow-lg no-print">
              <Check className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
              <span>{exportStatus}</span>
            </div>
          )}

          {/* Subtle Interaction Hint */}
          <div className="absolute bottom-3 right-3 hidden sm:block text-[11px] font-mono text-slate-400 dark:text-slate-500 bg-white/70 dark:bg-slate-950/60 px-2 py-1 rounded-lg pointer-events-none no-print">
            Drag to pan · Scroll to zoom · Double-click to fit
          </div>
        </div>
      </div>

      {/* Dedicated Landscape Print Surface for Clean PDF Export */}
      <div className="hidden print:block uml-print-only">
        <div className="text-center mb-3">
          <h1 className="text-base font-bold text-slate-900">{diagram.title}</h1>
          <div className="text-xs text-slate-500">Dugsiga SMS — UML Workspace</div>
        </div>
        <div ref={printSvgRef} className="w-full flex items-center justify-center" />
      </div>
    </>
  );
}
