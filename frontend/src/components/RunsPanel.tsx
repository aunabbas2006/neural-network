import { useMemo, useState } from "react";
import { LossChart } from "./LossChart";

export interface RunRecord {
  id: string;
  label: string;
  color: string;
  createdAt: number;
  epochs: number;
  finalTrain: number;
  finalTest: number;
  /** Downsampled test-loss curve. */
  curve: number[];
}

export interface RunsPanelProps {
  runs: RunRecord[];
  live: { label: string; curve: number[]; epochs: number; finalTest: number };
  onDelete: (id: string) => void;
  onClear: () => void;
  onArchiveNow: () => void;
}

/** Experiment tracker: every finished run is archived so you can overlay loss curves. */
export function RunsPanel({ runs, live, onDelete, onClear, onArchiveNow }: RunsPanelProps) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [log, setLog] = useState(true);

  const series = useMemo(() => {
    const s = runs
      .filter((r) => !hidden.has(r.id))
      .map((r) => ({ label: r.label, color: r.color, values: r.curve, dashed: true }));
    if (!hidden.has("live")) s.push({ label: "current", color: "#F2F3F5", values: live.curve, dashed: false });
    return s;
  }, [runs, hidden, live.curve]);

  const best = runs.reduce<RunRecord | null>((b, r) => (!b || r.finalTest < b.finalTest ? r : b), null);

  const toggle = (id: string) =>
    setHidden((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6 text-[13.5px] text-pg-muted">
     <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span>Test loss per run</span>
        <label className="flex items-center gap-1 cursor-pointer">
          <input type="checkbox" checked={log} onChange={(e) => setLog(e.target.checked)} />
          <span>Log scale</span>
        </label>
      </div>
      <LossChart series={series} width={300} height={110} log={log} />
      <p className="text-[12.5px] text-pg-dim">Runs are archived automatically when you reset or change the setup.</p>
     </div>
     <div className="space-y-2">

      <div className="space-y-1 max-h-[120px] overflow-auto thin-scroll">
        <RunRow
          color="#F2F3F5"
          label={`Current: ${live.label}`}
          sub={`epoch ${live.epochs} · test ${live.finalTest.toFixed(3)}`}
          visible={!hidden.has("live")}
          onToggle={() => toggle("live")}
        />
        {runs.map((r) => (
          <RunRow
            key={r.id}
            color={r.color}
            label={r.label}
            sub={`epoch ${r.epochs} · test ${r.finalTest.toFixed(3)} · train ${r.finalTrain.toFixed(3)}`}
            visible={!hidden.has(r.id)}
            onToggle={() => toggle(r.id)}
            onDelete={() => onDelete(r.id)}
            best={best?.id === r.id}
          />
        ))}
      </div>
      <div className="flex gap-2">
        <button type="button" className="btn flex-1" onClick={onArchiveNow}>
          Archive current run
        </button>
        <button type="button" className="btn" onClick={onClear} disabled={runs.length === 0}>
          Clear
        </button>
      </div>
     </div>
    </div>
  );
}

function RunRow({
  color,
  label,
  sub,
  visible,
  onToggle,
  onDelete,
  best,
}: {
  color: string;
  label: string;
  sub: string;
  visible: boolean;
  onToggle: () => void;
  onDelete?: () => void;
  best?: boolean;
}) {
  return (
    <div className={"card flex items-center gap-2 px-1.5 py-1 transition-opacity duration-300 animate-fade-up " + (visible ? "" : "opacity-50")}>
      <input type="checkbox" checked={visible} onChange={onToggle} title="Show on chart" />
      <span className="w-3 h-0.5 shrink-0" style={{ background: color }} />
      <div className="flex-1 min-w-0">
        <div className="text-pg-text truncate">
          {label}
          {best && <span className="ml-1 text-accent-300">(best)</span>}
        </div>
        <div className="text-[11.5px] text-pg-dim font-mono">{sub}</div>
      </div>
      {onDelete && (
        <button type="button" onClick={onDelete} className="text-pg-dim hover:text-rose-300 px-1" aria-label="delete">
          ×
        </button>
      )}
    </div>
  );
}
