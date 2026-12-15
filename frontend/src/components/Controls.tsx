import type { Activation, Regularization } from "../api/types";
import { useAnimatedNumber } from "../util/hooks";

export interface ControlsProps {
  isPlaying: boolean;
  iter: number;
  onPlayPause: () => void;
  onStep: () => void;
  onReset: () => void;
  learningRate: number;
  onLearningRate: (v: number) => void;
  activation: Activation;
  onActivation: (v: Activation) => void;
  regularization: Regularization;
  onRegularization: (v: Regularization) => void;
  regularizationRate: number;
  onRegularizationRate: (v: number) => void;
  batchSize: number;
  onBatchSize: (v: number) => void;
  speed: number;
  onSpeed: (v: number) => void;
  targetLoss: number;
  onTargetLoss: (v: number) => void;
  maxEpochs: number;
  onMaxEpochs: (v: number) => void;
}

export const LEARNING_RATES = [0.00001, 0.0001, 0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 1, 3, 10];
const REG_RATES = [0, 0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 1, 3, 10];
const SPEEDS = [1, 5, 10, 25];

const ICON_PLAY = "M8 5v14l11-7z";
const ICON_PAUSE = "M6 4h4v16H6zM14 4h4v16h-4z";

const LINE_INPUT =
  "w-full min-w-0 bg-transparent border-0 border-b border-[rgba(242,243,245,0.2)] py-0.5 text-[14.5px] text-pg-text outline-none focus:border-accent-400 tabular-nums placeholder:text-pg-dim";

/**
 * Bottom "forge console": transport, epoch counter and every training
 * hyperparameter as numbered caption cells.
 */
export function Controls(p: ControlsProps) {
  const animatedIter = useAnimatedNumber(p.iter, 250);
  const cells: Array<{ label: string; node: React.ReactNode }> = [
    {
      label: "Learning rate",
      node: (
        <Select
          value={p.learningRate.toString()}
          onChange={(v) => p.onLearningRate(Number(v))}
          options={LEARNING_RATES.map((r) => ({ value: r.toString(), label: r.toString() }))}
        />
      ),
    },
    {
      label: "Activation",
      node: (
        <Select
          value={p.activation}
          onChange={(v) => p.onActivation(v as Activation)}
          options={[
            { value: "tanh", label: "Tanh" },
            { value: "relu", label: "ReLU" },
            { value: "sigmoid", label: "Sigmoid" },
            { value: "linear", label: "Linear" },
          ]}
        />
      ),
    },
    {
      label: "Regularization",
      node: (
        <Select
          value={p.regularization}
          onChange={(v) => p.onRegularization(v as Regularization)}
          options={[
            { value: "none", label: "None" },
            { value: "L1", label: "L1" },
            { value: "L2", label: "L2" },
          ]}
        />
      ),
    },
    {
      label: "Reg. rate",
      node: (
        <Select
          value={p.regularizationRate.toString()}
          onChange={(v) => p.onRegularizationRate(Number(v))}
          options={REG_RATES.map((r) => ({ value: r.toString(), label: r.toString() }))}
        />
      ),
    },
    {
      label: `Batch size · ${p.batchSize}`,
      node: (
        <input
          type="range"
          min={1}
          max={30}
          value={p.batchSize}
          onChange={(e) => p.onBatchSize(Number(e.target.value))}
          className="slider w-full mt-2.5"
          style={{ ["--fill" as string]: `${((p.batchSize - 1) / 29) * 100}%` }}
          aria-label="Batch size"
        />
      ),
    },
    {
      label: "Epochs / step",
      node: (
        <Select
          value={p.speed.toString()}
          onChange={(v) => p.onSpeed(Number(v))}
          options={SPEEDS.map((s) => ({ value: s.toString(), label: `${s}×` }))}
        />
      ),
    },
    {
      label: "Auto-stop",
      node: (
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            step="0.001"
            min={0}
            className={LINE_INPUT}
            value={p.targetLoss || ""}
            placeholder="off"
            aria-label="Target test loss"
            onChange={(e) => p.onTargetLoss(Number(e.target.value) || 0)}
          />
          <input
            type="number"
            min={0}
            className={LINE_INPUT}
            value={p.maxEpochs || ""}
            placeholder="∞"
            aria-label="Maximum epochs"
            onChange={(e) => p.onMaxEpochs(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="flex items-center gap-6 h-full px-5">
      <div className="flex items-center gap-3 shrink-0">
        <RoundBtn onClick={p.onReset} label="reset" title="Reset (R)" extra="hover:-rotate-45">
          <path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z" />
        </RoundBtn>
        <button
          type="button"
          onClick={p.onPlayPause}
          className="relative w-14 h-14 rounded-full bg-accent-500 text-ash-950 hover:bg-accent-400 hover:scale-105 shadow-[0_0_32px_-4px_rgba(198,244,50,0.75)] flex items-center justify-center"
          aria-label={p.isPlaying ? "pause" : "play"}
          title={p.isPlaying ? "Pause (Space)" : "Play (Space)"}
        >
          {p.isPlaying && (
            <>
              <span className="absolute inset-0 rounded-full border-2 border-accent-400/70 animate-pulse-ring" />
              <span className="absolute inset-0 rounded-full border-2 border-accent-300/50 animate-pulse-ring" style={{ animationDelay: ".7s" }} />
            </>
          )}
          <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" key={p.isPlaying ? "pause" : "play"} className="animate-pop">
            <path d={p.isPlaying ? ICON_PAUSE : ICON_PLAY} />
          </svg>
        </button>
        <RoundBtn onClick={p.onStep} label="step" title="One step (S)" extra="hover:translate-x-0.5">
          <path d="M6 18l8.5-6L6 6v12zM16 6h2v12h-2z" />
        </RoundBtn>
      </div>

      <div className="shrink-0 pr-2">
        <div className="section-title text-[12px]">Epoch</div>
        <div className="num text-[34px] text-pg-text mt-1 tracking-[-0.02em]">{Math.round(animatedIter).toString().padStart(6, "0")}</div>
      </div>

      <div className="flex-1 min-w-0 grid grid-cols-7 gap-x-5">
        {cells.map((c, i) => (
          <div key={i} className="mask min-w-0">
            <div className="m-up flex items-center gap-3 min-w-0" style={{ animationDelay: `${0.73 + i * 0.07}s` }}>
              <span className="num text-[26px] text-pg-text/90 max-[1600px]:hidden">{String(i + 1).padStart(2, "0")}</span>
              <div className="flex-1 min-w-0 border-l border-[rgba(242,243,245,0.4)] pl-3">
                <div className="text-[12px] uppercase tracking-[0.06em] text-[rgba(242,243,245,0.7)] whitespace-nowrap overflow-hidden text-ellipsis">
                  {c.label}
                </div>
                {c.node}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function RoundBtn({
  onClick,
  label,
  title,
  extra,
  children,
}: {
  onClick: () => void;
  label: string;
  title: string;
  extra: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "w-10 h-10 rounded-full border border-[rgba(242,243,245,0.22)] bg-[rgba(17,18,20,0.5)] hover:border-accent-400 hover:text-accent-100 text-pg-text flex items-center justify-center " +
        extra
      }
      aria-label={label}
      title={title}
    >
      <svg viewBox="0 0 24 24" width={17} height={17} fill="currentColor">
        {children}
      </svg>
    </button>
  );
}

const CARET =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23C6F432' stroke-width='1.4'/%3E%3C/svg%3E\")";

export function Select({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <select
      className="w-full appearance-none bg-transparent border-0 border-b border-[rgba(242,243,245,0.2)] py-0.5 pr-5 text-[14.5px] text-pg-text outline-none focus:border-accent-400 cursor-pointer"
      style={{ backgroundImage: CARET, backgroundRepeat: "no-repeat", backgroundPosition: "right 2px center" }}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
