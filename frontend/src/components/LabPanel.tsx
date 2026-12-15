import { useRef, useState } from "react";
import { api } from "../api/client";
import type { Activation, Config, Point } from "../api/types";

export interface SweepResult {
  id: string;
  learningRate: number;
  activation: Activation;
  networkShape: number[];
  lossTest: number;
  lossTrain: number;
  ms: number;
}

export interface LabPanelProps {
  baseConfig: Config;
  customPoints: Point[] | null;
  batchSize: number;
  regularizationRate: number;
  onApply: (r: SweepResult) => void;
  onError: (msg: string) => void;
}

const LR_OPTS = [0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 1];
const ACT_OPTS: Activation[] = ["tanh", "relu", "sigmoid", "linear"];
const ARCH_OPTS: number[][] = [[2], [4], [4, 2], [8, 4], [6, 6, 4]];
const EPOCH_OPTS = [25, 50, 100, 200];
const CHUNK = 25;

/**
 * Hyper-parameter Lab: grid search over learning rate × activation ×
 * architecture. Each trial trains in its own throw-away backend session on
 * the same dataset settings, then the leaderboard ranks them by test loss.
 */
export function LabPanel({ baseConfig, customPoints, batchSize, regularizationRate, onApply, onError }: LabPanelProps) {
  const [lrs, setLrs] = useState<number[]>([0.01, 0.03, 0.1]);
  const [acts, setActs] = useState<Activation[]>(["tanh", "relu"]);
  const [archs, setArchs] = useState<string[]>(["4,2", "8,4"]);
  const [epochs, setEpochs] = useState(50);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, current: "" });
  const [results, setResults] = useState<SweepResult[]>([]);
  const cancelRef = useRef(false);

  const total = lrs.length * acts.length * archs.length;

  const toggle = <T,>(list: T[], v: T, set: (l: T[]) => void) =>
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  async function run() {
    if (total === 0) return;
    cancelRef.current = false;
    setRunning(true);
    setResults([]);
    const totalSteps = total * Math.ceil(epochs / CHUNK);
    let stepsDone = 0;
    setProgress({ done: 0, total: totalSteps, current: "" });
    try {
      for (const arch of archs) {
        for (const act of acts) {
          for (const lr of lrs) {
            if (cancelRef.current) throw new Error("__cancel");
            const shape = arch.split(",").map(Number);
            const label = `[${arch}] ${act} lr=${lr}`;
            setProgress((p) => ({ ...p, current: label }));
            const t0 = performance.now();
            let snap = await api.createSession({
              ...baseConfig,
              activation: act,
              networkShape: shape,
            });
            const sid = snap.sessionId;
            try {
              if (customPoints) snap = await api.setCustomData(sid, customPoints);
              let remaining = epochs;
              while (remaining > 0) {
                if (cancelRef.current) throw new Error("__cancel");
                const n = Math.min(CHUNK, remaining);
                snap = await api.train(sid, { epochs: n, learningRate: lr, regularizationRate, batchSize });
                remaining -= n;
                stepsDone++;
                setProgress((p) => ({ ...p, done: stepsDone }));
              }
              const result: SweepResult = {
                id: `${arch}|${act}|${lr}`,
                learningRate: lr,
                activation: act,
                networkShape: shape,
                lossTest: snap.lossTest,
                lossTrain: snap.lossTrain,
                ms: performance.now() - t0,
              };
              setResults((prev) => [...prev, result].sort((a, b) => a.lossTest - b.lossTest));
            } finally {
              api.deleteSession(sid).catch(() => undefined);
            }
          }
        }
      }
    } catch (e) {
      if ((e as Error).message !== "__cancel") onError((e as Error).message);
    } finally {
      setRunning(false);
      setProgress((p) => ({ ...p, current: "" }));
    }
  }

  const pct = progress.total ? (progress.done / progress.total) * 100 : 0;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6 text-[13.5px] text-pg-muted">
     <div className="space-y-2.5">
      <p className="text-[12.5px] text-pg-dim">
        Grid search: every combination is trained in its own backend session on the current dataset settings, then ranked by test loss.
      </p>
      <Group label="Learning rates">
        {LR_OPTS.map((lr) => (
          <Chip key={lr} on={lrs.includes(lr)} disabled={running} onClick={() => toggle(lrs, lr, setLrs)}>
            {lr}
          </Chip>
        ))}
      </Group>
      <Group label="Activations">
        {ACT_OPTS.map((a) => (
          <Chip key={a} on={acts.includes(a)} disabled={running} onClick={() => toggle(acts, a, setActs)}>
            {a}
          </Chip>
        ))}
      </Group>
      <Group label="Hidden layers">
        {ARCH_OPTS.map((a) => {
          const k = a.join(",");
          return (
            <Chip key={k} on={archs.includes(k)} disabled={running} onClick={() => toggle(archs, k, setArchs)}>
              [{k}]
            </Chip>
          );
        })}
      </Group>
      <Group label="Epochs per trial">
        {EPOCH_OPTS.map((e) => (
          <Chip key={e} on={epochs === e} disabled={running} onClick={() => setEpochs(e)}>
            {e}
          </Chip>
        ))}
      </Group>

      {running ? (
        <div className="space-y-1">
          <div className="h-[3px] bg-[rgba(242,243,245,0.12)] overflow-hidden">
            <div className="h-full progress-shimmer transition-[width] duration-300" style={{ width: `${pct}%` }} />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="truncate">Training {progress.current}</span>
            <button type="button" className="btn px-2 py-0.5" onClick={() => (cancelRef.current = true)}>
              Stop
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn-primary w-full" onClick={() => void run()} disabled={total === 0}>
          Run sweep ({total} trial{total !== 1 ? "s" : ""})
        </button>
      )}
     </div>

     <div>
      {results.length === 0 && <p className="text-pg-dim pt-6 text-center">Results appear here, best first.</p>}
      {results.length > 0 && (
        <div>
          <p className="mb-1">Results (best first)</p>
          <div className="space-y-1 max-h-[150px] overflow-auto thin-scroll">
            {results.map((r, i) => (
              <div key={r.id} className={"card flex items-center gap-2 px-1.5 py-1 animate-fade-up " + (i === 0 ? "!border-accent-500/70" : "")}>
                <span className="w-4 text-center font-mono text-pg-dim">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <div className="text-pg-text truncate">
                    [{r.networkShape.join(",")}] {r.activation} · lr {r.learningRate}
                  </div>
                  <div className="text-pg-dim font-mono text-[11.5px]">
                    test {r.lossTest.toFixed(4)} · train {r.lossTrain.toFixed(4)} · {(r.ms / 1000).toFixed(1)}s
                  </div>
                </div>
                <button type="button" className="btn px-2 py-0.5" onClick={() => onApply(r)} disabled={running}>
                  Apply
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
     </div>
    </div>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1">{label}</div>
      <div className="flex flex-wrap gap-1">{children}</div>
    </div>
  );
}

function Chip({ on, onClick, children, disabled }: { on: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={"chip font-mono disabled:opacity-50 " + (on ? "chip-on" : "chip-off")}>
      {children}
    </button>
  );
}
