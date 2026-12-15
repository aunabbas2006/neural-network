import { useRef } from "react";
import type { Config, ParamsPayload } from "../api/types";

export interface Checkpoint {
  id: string;
  name: string;
  createdAt: number;
  iter: number;
  lossTrain: number;
  lossTest: number;
  config: Config;
  params: ParamsPayload;
  learningRate: number;
}

export interface CheckpointsPanelProps {
  checkpoints: Checkpoint[];
  onSave: () => void;
  onRestore: (c: Checkpoint) => void;
  onDelete: (id: string) => void;
  onExportModel: () => void;
  onImportModel: (file: File) => void;
  onExportPng: () => void;
}

export function shapeKey(c: Config): string {
  return `${c.problem}|${c.features.join(",")}|${c.networkShape.join("-")}`;
}

/** Save / restore model weights, plus import & export of models and images. */
export function CheckpointsPanel({
  checkpoints,
  onSave,
  onRestore,
  onDelete,
  onExportModel,
  onImportModel,
  onExportPng,
}: CheckpointsPanelProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6 text-[13.5px] text-pg-muted">
     <div className="space-y-2">
      <button type="button" className="btn-primary w-full" onClick={onSave}>
        Save checkpoint
      </button>
      <div className="grid grid-cols-3 gap-1.5">
        <button type="button" className="btn" onClick={onExportModel}>
          Export model
        </button>
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
          Import model
        </button>
        <button type="button" className="btn" onClick={onExportPng}>
          Save PNG
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportModel(f);
          e.target.value = "";
        }}
      />

      <p className="text-[12.5px] text-pg-dim">Checkpoints keep the weights in this browser. Export a model to move it elsewhere.</p>
     </div>
      <div className="space-y-1 max-h-[160px] overflow-auto thin-scroll">
        {checkpoints.length === 0 && (
          <p className="text-pg-dim py-3 text-center">No checkpoints yet. Train a bit, then save one to roll back later.</p>
        )}
        {checkpoints.map((c) => (
          <div key={c.id} className="card p-1.5 flex items-center gap-2 animate-fade-up">
            <div className="flex-1 min-w-0">
              <div className="text-pg-text truncate">{c.name}</div>
              <div className="text-[11.5px] text-pg-dim font-mono">
                test loss {c.lossTest.toFixed(3)} · [{c.config.networkShape.join(",")}] {c.config.activation}
              </div>
            </div>
            <button type="button" className="btn px-2 py-0.5" title="Restore weights" onClick={() => onRestore(c)}>
              Restore
            </button>
            <button type="button" className="text-pg-dim hover:text-rose-300 px-1" onClick={() => onDelete(c.id)} title="Delete" aria-label="delete">
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
