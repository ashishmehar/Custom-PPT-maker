import React, { useEffect, useRef, useState } from 'react';
import {
  Eraser,
  Eye,
  EyeOff,
  Highlighter,
  MousePointer2,
  PenTool,
  Radio,
  Undo2,
} from 'lucide-react';

type AnnotatorTool = 'cursor' | 'pen' | 'highlighter' | 'laser';

interface Stroke {
  tool: 'pen' | 'highlighter';
  color: string;
  size: number;
  points: Array<{ x: number; y: number }>;
}

interface LaserPoint {
  x: number;
  y: number;
  t: number;
}

interface PresentAnnotatorProps {
  slideKey: string;
  isLabeledDiagram?: boolean;
  labelsVisible?: boolean;
  onToggleLabels?: () => void;
}

const COLORS = ['#EF4444', '#2563EB', '#F59E0B', '#10B981'];

/**
 * Classroom digital-board overlay for fullscreen Present Mode.
 * Provides Pen, Highlighter, fading Laser Pointer, Undo, Clear, and
 * Show/Hide Labels (quiz reveal) for Labeled Map & Diagram slides.
 */
export default function PresentAnnotator({
  slideKey,
  isLabeledDiagram = false,
  labelsVisible = true,
  onToggleLabels,
}: PresentAnnotatorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<AnnotatorTool>('cursor');
  const [color, setColor] = useState<string>('#EF4444');
  const [strokes, setStrokes] = useState<Stroke[]>([]);

  const activeStrokeRef = useRef<Stroke | null>(null);
  const laserRef = useRef<LaserPoint[]>([]);
  const rafRef = useRef<number | null>(null);

  // Clear ink cleanly when changing slides
  useEffect(() => {
    setStrokes([]);
    activeStrokeRef.current = null;
    laserRef.current = [];
  }, [slideKey]);

  // Size canvas to exact viewport DPR
  useEffect(() => {
    const resize = () => {
      const c = canvasRef.current;
      if (!c) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = window.innerWidth;
      const h = window.innerHeight;
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      c.style.width = `${w}px`;
      c.style.height = `${h}px`;
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  // Render loop for strokes + smooth fading laser trail
  useEffect(() => {
    const draw = () => {
      const c = canvasRef.current;
      if (!c) return;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      const renderStroke = (s: Stroke) => {
        if (s.points.length < 2) return;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.size;
        ctx.globalAlpha = s.tool === 'highlighter' ? 0.34 : 0.96;
        ctx.beginPath();
        ctx.moveTo(s.points[0].x, s.points[0].y);
        for (let i = 1; i < s.points.length; i++) {
          ctx.lineTo(s.points[i].x, s.points[i].y);
        }
        ctx.stroke();
        ctx.restore();
      };

      strokes.forEach(renderStroke);
      if (activeStrokeRef.current) renderStroke(activeStrokeRef.current);

      const now = performance.now();
      laserRef.current = laserRef.current.filter((pt) => now - pt.t < 650);
      const lpts = laserRef.current;
      if (lpts.length > 0) {
        for (let i = 1; i < lpts.length; i++) {
          const age = (now - lpts[i].t) / 650;
          const alpha = Math.max(0, 1 - age);
          ctx.save();
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#EF4444';
          ctx.globalAlpha = alpha * 0.78;
          ctx.lineWidth = 4 * alpha + 1.5;
          ctx.beginPath();
          ctx.moveTo(lpts[i - 1].x, lpts[i - 1].y);
          ctx.lineTo(lpts[i].x, lpts[i].y);
          ctx.stroke();
          ctx.restore();
        }
        const tip = lpts[lpts.length - 1];
        ctx.save();
        ctx.fillStyle = '#EF4444';
        ctx.shadowColor = '#EF4444';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
      rafRef.current = requestAnimationFrame(draw);
    };
    rafRef.current = requestAnimationFrame(draw);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [strokes]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'cursor') return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = { x: e.clientX, y: e.clientY };
    if (tool === 'laser') {
      laserRef.current.push({ ...pt, t: performance.now() });
      return;
    }
    activeStrokeRef.current = {
      tool,
      color,
      size: tool === 'highlighter' ? 18 : 3.5,
      points: [pt],
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'cursor') return;
    if (tool === 'laser') {
      laserRef.current.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      return;
    }
    if (!activeStrokeRef.current) return;
    e.stopPropagation();
    activeStrokeRef.current.points.push({ x: e.clientX, y: e.clientY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeStrokeRef.current) {
      const done = activeStrokeRef.current;
      activeStrokeRef.current = null;
      if (done.points.length > 1) {
        setStrokes((prev) => [...prev, done]);
      }
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className={`fixed inset-0 z-40 ${
          tool === 'cursor'
            ? 'pointer-events-none'
            : tool === 'laser'
              ? 'pointer-events-auto cursor-none'
              : 'pointer-events-auto cursor-crosshair'
        }`}
      />

      {/* Compact Classroom Teaching Toolbar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900/92 text-white border border-white/15 shadow-2xl backdrop-blur-md"
      >
        {(
          [
            { id: 'cursor', icon: MousePointer2, label: 'Cursor' },
            { id: 'pen', icon: PenTool, label: 'Pen' },
            { id: 'highlighter', icon: Highlighter, label: 'Highlighter' },
            { id: 'laser', icon: Radio, label: 'Laser' },
          ] as const
        ).map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTool(id)}
            title={label}
            className={`px-2 py-1.5 rounded-lg flex items-center gap-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              tool === id
                ? 'bg-[#2563EB] text-white'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}

        <div className="w-px h-5 bg-white/15 mx-1" />

        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => {
              setColor(c);
              if (tool === 'cursor' || tool === 'laser') setTool('pen');
            }}
            title={`Color ${c}`}
            className={`w-5 h-5 rounded-full border-2 transition-transform ${
              color === c ? 'border-white scale-110' : 'border-transparent hover:scale-105'
            }`}
            style={{ backgroundColor: c }}
          />
        ))}

        <div className="w-px h-5 bg-white/15 mx-1" />

        <button
          type="button"
          onClick={() => setStrokes((prev) => prev.slice(0, -1))}
          disabled={strokes.length === 0}
          title="Undo last stroke"
          className="p-1.5 rounded-lg text-slate-200 hover:bg-white/10 disabled:opacity-35"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setStrokes([])}
          disabled={strokes.length === 0}
          title="Clear board ink"
          className="p-1.5 rounded-lg text-slate-200 hover:bg-white/10 disabled:opacity-35"
        >
          <Eraser className="w-3.5 h-3.5" />
        </button>

        {isLabeledDiagram && onToggleLabels && (
          <>
            <div className="w-px h-5 bg-white/15 mx-1" />
            <button
              type="button"
              onClick={onToggleLabels}
              className={`px-2 py-1.5 rounded-lg flex items-center gap-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                labelsVisible
                  ? 'bg-emerald-600/90 text-white'
                  : 'bg-amber-500 text-slate-950'
              }`}
              title="Toggle diagram labels for live classroom quiz"
            >
              {labelsVisible ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Labels On</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Reveal Labels</span>
                </>
              )}
            </button>
          </>
        )}
      </div>
    </>
  );
}
