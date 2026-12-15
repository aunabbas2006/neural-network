import { useEffect, useRef } from "react";
import type { ClassificationDataset, Point, Problem, RegressionDataset } from "../api/types";
import { valueToHex } from "../util/colors";

const CLASSIFY: ClassificationDataset[] = ["circle", "xor", "gauss"];
const REGRESS: RegressionDataset[] = ["reg-plane", "reg-gauss"];

export const DATASET_LABELS: Record<string, string> = {
  circle: "Circle",
  xor: "XOR",
  gauss: "Gaussian",
  spiral: "Spiral",
  "reg-plane": "Plane",
  "reg-gauss": "Multi gaussian",
  custom: "Custom",
};

export interface DatasetSelectorProps {
  problem: Problem;
  classificationDataset: ClassificationDataset;
  regressionDataset: RegressionDataset;
  customActive: boolean;
  customPoints?: Point[];
  onSelectClassification: (key: ClassificationDataset) => void;
  onSelectRegression: (key: RegressionDataset) => void;
  onOpenStudio: () => void;
  thumbnails: Record<string, Point[]>;
}

export function DatasetSelector({
  problem,
  classificationDataset,
  regressionDataset,
  customActive,
  customPoints,
  onSelectClassification,
  onSelectRegression,
  onOpenStudio,
  thumbnails,
}: DatasetSelectorProps) {
  const items =
    problem === "classification"
      ? CLASSIFY.map((k) => ({
          key: k as string,
          selected: !customActive && k === classificationDataset,
          onClick: () => onSelectClassification(k),
        }))
      : REGRESS.map((k) => ({
          key: k as string,
          selected: !customActive && k === regressionDataset,
          onClick: () => onSelectRegression(k),
        }));

  return (
    <div className="grid grid-cols-3 gap-1.5 stagger">
      {items.map((item) => (
        <Card key={item.key} label={DATASET_LABELS[item.key]} selected={item.selected} onClick={item.onClick}>
          <Thumbnail data={thumbnails[item.key]} />
        </Card>
      ))}
      <Card label="Draw" selected={customActive} onClick={onOpenStudio}>
        {customActive && customPoints?.length ? (
          <Thumbnail data={customPoints} />
        ) : (
          <div className="w-[52px] h-[52px] border border-dashed border-[rgba(242,243,245,0.3)] flex items-center justify-center text-pg-muted text-xl transition-transform duration-300 group-hover:rotate-90">
            +
          </div>
        )}
      </Card>
    </div>
  );
}

function Card({
  label,
  selected,
  onClick,
  children,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={
        "group border rounded-sm p-1 transition-all duration-200 flex flex-col items-center bg-[rgba(17,18,20,0.55)] hover:-translate-y-0.5 " +
        (selected
          ? "border-accent-500/90 shadow-[0_0_18px_-4px_rgba(198,244,50,0.65)]"
          : "border-[rgba(242,243,245,0.12)] hover:border-accent-700")
      }
      title={label}
    >
      {children}
      <span className="text-[10.5px] uppercase tracking-normal text-pg-muted mt-1 truncate max-w-full">{label}</span>
    </button>
  );
}

function Thumbnail({ data }: { data?: Point[] }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio ?? 1;
    canvas.width = 52 * dpr;
    canvas.height = 52 * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, 52, 52);
    if (!data) return;
    const range = 12;
    for (const [x, y, label] of data) {
      const cx = ((x + range / 2) / range) * 52;
      const cy = 52 - ((y + range / 2) / range) * 52;
      ctx.fillStyle = valueToHex(label);
      ctx.fillRect(cx - 1.2, cy - 1.2, 2.4, 2.4);
    }
  }, [data]);
  return <canvas ref={ref} style={{ width: 52, height: 52 }} />;
}
