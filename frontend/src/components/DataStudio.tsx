import { useCallback, useEffect, useRef, useState } from "react";
import type { Point, Problem } from "../api/types";
import { valueToHex } from "../util/colors";
import { Modal } from "./ui";

export interface DataStudioProps {
  open: boolean;
  problem: Problem;
  initialPoints: Point[];
  onClose: () => void;
  onApply: (points: Point[]) => void;
  onUseBuiltIn: () => void;
  customActive: boolean;
}

const S = 420;
const DOMAIN = 6;
type Tool = "paint" | "erase";

/**
 * Data Studio: paint your own training set. Click/drag to spray points of the
 * current class (or regression value); erase with the eraser tool or right-click.
 */
export function DataStudio({ open, problem, initialPoints, onClose, onApply, onUseBuiltIn, customActive }: DataStudioProps) {
  const [points, setPoints] = useState<Point[]>([]);
  const [label, setLabel] = useState(1);
  const [tool, setTool] = useState<Tool>("paint");
  const [brush, setBrush] = useState(0.6);
  const [density, setDensity] = useState(4);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef<false | "paint" | "erase">(false);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (open) setPoints(customActive ? initialPoints : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    setLabel(1);
  }, [problem]);

  // render
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const dpr = window.devicePixelRatio ?? 1;
    c.width = S * dpr;
    c.height = S * dpr;
    const ctx = c.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, S, S);
    for (let i = -6; i <= 6; i++) {
      const p = ((i + DOMAIN) / (2 * DOMAIN)) * S;
      ctx.lineWidth = i === 0 ? 1.5 : 1;
      ctx.strokeStyle = i === 0 ? "rgba(242,243,245,0.22)" : "rgba(242,243,245,0.06)";
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, S);
      ctx.moveTo(0, p);
      ctx.lineTo(S, p);
      ctx.stroke();
    }
    for (const [x, y, l] of points) {
      const px = ((x + DOMAIN) / (2 * DOMAIN)) * S;
      const py = S - ((y + DOMAIN) / (2 * DOMAIN)) * S;
      ctx.beginPath();
      ctx.arc(px, py, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = valueToHex(l);
      ctx.fill();
    }
  }, [points, open]);

  const toData = (e: React.PointerEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 2 * DOMAIN - DOMAIN;
    const y = DOMAIN - ((e.clientY - rect.top) / rect.height) * 2 * DOMAIN;
    return { x, y };
  };

  const applyBrush = useCallback(
    (x: number, y: number, mode: "paint" | "erase") => {
      if (mode === "erase") {
        setPoints((prev) => prev.filter(([px, py]) => Math.hypot(px - x, py - y) > brush));
        return;
      }
      setPoints((prev) => {
        if (prev.length >= 5000) return prev;
        const add: Point[] = [];
        for (let i = 0; i < density; i++) {
          const r = brush * Math.sqrt(Math.random());
          const a = Math.random() * Math.PI * 2;
          const px = Math.max(-5.95, Math.min(5.95, x + r * Math.cos(a)));
          const py = Math.max(-5.95, Math.min(5.95, y + r * Math.sin(a)));
          add.push([+px.toFixed(3), +py.toFixed(3), label]);
        }
        return [...prev, ...add];
      });
    },
    [brush, density, label],
  );

  const counts = points.reduce(
    (acc, p) => {
      if (p[2] >= 0) acc.pos++;
      else acc.neg++;
      return acc;
    },
    { pos: 0, neg: 0 },
  );

  const generateNoiseRing = () => {
    // quick preset: two interleaved moons
    const out: Point[] = [];
    for (let i = 0; i < 120; i++) {
      const t = (Math.PI * i) / 120;
      out.push([+(Math.cos(t) * 3.5 - 1.2 + (Math.random() - 0.5) * 0.6).toFixed(3), +(Math.sin(t) * 3.5 - 0.8 + (Math.random() - 0.5) * 0.6).toFixed(3), 1]);
      out.push([+(1.2 - Math.cos(t) * 3.5 + (Math.random() - 0.5) * 0.6).toFixed(3), +(0.8 - Math.sin(t) * 3.5 + (Math.random() - 0.5) * 0.6).toFixed(3), problem === "classification" ? -1 : -0.6]);
    }
    setPoints(out);
  };

  if (!open) return null;

  return (
    <Modal onClose={onClose} title="Draw your own data" subtitle="Click and drag to add points, right-click to erase.">
      <div className="flex flex-col md:flex-row gap-5">
        <div
          className="relative overflow-hidden border border-pg-border bg-pg-raised touch-none"
          style={{ width: S, height: S, cursor: "none" }}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            const mode = e.button === 2 ? "erase" : tool;
            drawing.current = mode;
            const { x, y } = toData(e);
            applyBrush(x, y, mode);
          }}
          onPointerMove={(e) => {
            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
            setCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top });
            if (!drawing.current) return;
            const { x, y } = toData(e);
            applyBrush(x, y, drawing.current);
          }}
          onPointerUp={() => (drawing.current = false)}
          onPointerLeave={() => {
            drawing.current = false;
            setCursor(null);
          }}
        >
          <canvas ref={canvasRef} style={{ width: S, height: S }} className="block" />
          {cursor && (
            <div
              className="absolute pointer-events-none rounded-full border"
              style={{
                left: cursor.x,
                top: cursor.y,
                width: (brush / (2 * DOMAIN)) * S * 2,
                height: (brush / (2 * DOMAIN)) * S * 2,
                transform: "translate(-50%,-50%)",
                borderColor: tool === "erase" ? "#C6F432" : valueToHex(label),
              }}
            />
          )}
          {points.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-pg-dim text-[15px]">
              Click & drag to paint points
            </div>
          )}
        </div>

        <div className="flex-1 min-w-[220px] space-y-4 text-[13.5px] text-pg-muted">
          <div>
            <div className="mb-1">Tool</div>
            <div className="flex gap-1.5">
              <button type="button" className={"chip " + (tool === "paint" ? "chip-on" : "chip-off")} onClick={() => setTool("paint")}>
                Paint
              </button>
              <button type="button" className={"chip " + (tool === "erase" ? "chip-on" : "chip-off")} onClick={() => setTool("erase")}>
                Erase
              </button>
            </div>
          </div>

          <div>
            <div className="mb-1">{problem === "classification" ? "Class" : `Target value: ${label.toFixed(2)}`}</div>
            {problem === "classification" ? (
              <div className="flex gap-1.5">
                <button
                  type="button"
                  className={"chip flex items-center gap-1.5 " + (label > 0 ? "chip-on" : "chip-off")}
                  onClick={() => {
                    setLabel(1);
                    setTool("paint");
                  }}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-positive" /> Positive (+1)
                </button>
                <button
                  type="button"
                  className={"chip flex items-center gap-1.5 " + (label < 0 ? "chip-on" : "chip-off")}
                  onClick={() => {
                    setLabel(-1);
                    setTool("paint");
                  }}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-negative" /> Negative (−1)
                </button>
              </div>
            ) : (
              <input
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={label}
                onChange={(e) => setLabel(Number(e.target.value))}
                className="slider w-full"
                style={{ ["--fill" as string]: `${((label + 1) / 2) * 100}%` }}
              />
            )}
          </div>

          <RangeRow label={`Brush radius: ${brush.toFixed(1)}`} min={0.1} max={2} step={0.1} value={brush} onChange={setBrush} />
          <RangeRow label={`Points per stroke: ${density}`} min={1} max={12} step={1} value={density} onChange={setDensity} />

          <div className="card p-2 space-y-1">
            <div className="flex justify-between">
              <span>Total points</span>
              <span className="font-mono text-pg-text">{points.length}</span>
            </div>
            {problem === "classification" && (
              <>
                <div className="flex justify-between">
                  <span className="text-positive">Positive</span>
                  <span className="font-mono">{counts.pos}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-negative">Negative</span>
                  <span className="font-mono">{counts.neg}</span>
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => setPoints([])}>
              Clear
            </button>
            <button type="button" className="btn" onClick={() => setPoints(initialPoints)}>
              Load current data
            </button>
            <button type="button" className="btn" onClick={generateNoiseRing}>
              Moons preset
            </button>
          </div>

          <div className="flex gap-2 pt-3 border-t border-pg-border">
            {customActive && (
              <button type="button" className="btn" onClick={onUseBuiltIn}>
                Back to built-in data
              </button>
            )}
            <button
              type="button"
              className="btn-primary flex-1 py-2"
              disabled={points.length < 4}
              onClick={() => onApply(points)}
            >
              Use these {points.length} points
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function RangeRow({
  label,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block text-[13.5px] text-pg-muted space-y-1.5">
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="slider w-full"
        style={{ ["--fill" as string]: `${((value - min) / (max - min)) * 100}%` }}
      />
    </label>
  );
}
