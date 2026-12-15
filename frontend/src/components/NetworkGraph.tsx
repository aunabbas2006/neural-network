import { useEffect, useMemo, useState } from "react";
import type { LinkInfo, NodeInfo } from "../api/types";
import { valueToHex, clamp } from "../util/colors";
import { Heatmap } from "./Heatmap";

export interface NetworkGraphProps {
  layers: NodeInfo[][];
  links: LinkInfo[];
  /** node id -> 2D boundary matrix used for the small heatmap inside each node. */
  boundaries: Record<string, number[][]>;
  xDomain: [number, number];
  yDomain: [number, number];
  features: string[];
  /** Animate links / output while training. */
  isPlaying?: boolean;
  onAddLayer: () => void;
  onRemoveLayer: () => void;
  onAddNeuron: (layerIdx: number) => void;
  onRemoveNeuron: (layerIdx: number) => void;
  selectedNodeId: string | null;
  onSelectNode: (id: string | null) => void;
  /** Click-to-edit a weight / bias. */
  onEditWeight: (source: string, dest: string, weight: number) => void;
  onEditBias: (id: string, bias: number) => void;
  featureLabels: Record<string, string>;
  /** Space available for the graph (px); nodes and gaps scale to fit. */
  availWidth?: number;
  availHeight?: number;
}

const NODE_GAP = 12;
const TOP = 44; // room for the +/- neuron controls
const LEFT = 60; // room for input labels

type Editing =
  | { kind: "weight"; source: string; dest: string; value: number; x: number; y: number }
  | { kind: "bias"; id: string; value: number; x: number; y: number };

export function NetworkGraph({
  layers,
  links,
  boundaries,
  xDomain,
  yDomain,
  features,
  isPlaying = false,
  onAddLayer,
  onRemoveLayer,
  onAddNeuron,
  onRemoveNeuron,
  selectedNodeId,
  onSelectNode,
  onEditWeight,
  onEditBias,
  featureLabels,
  availWidth = 900,
  availHeight = 480,
}: NetworkGraphProps) {
  const [hovered, setHovered] = useState<{ type: "weight" | "bias"; value: number; x: number; y: number } | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);

  const geometry = useMemo(() => {
    let maxNodes = 0;
    for (const layer of layers) maxNodes = Math.max(maxNodes, layer.length);
    const L = layers.length;
    const NODE_SIZE = Math.round(clamp((availHeight - TOP - 16 - (maxNodes - 1) * NODE_GAP) / Math.max(1, maxNodes), 26, 58));
    const COLUMN_GAP = clamp((availWidth - LEFT - 70 - L * NODE_SIZE) / Math.max(1, L - 1), 56, 230);
    const innerH = maxNodes * NODE_SIZE + (maxNodes - 1) * NODE_GAP;
    const height = innerH + TOP + 10;
    const width = LEFT + layers.length * NODE_SIZE + (layers.length - 1) * COLUMN_GAP + 60;
    const pos: Record<string, { x: number; y: number }> = {};
    const colX: number[] = [];
    layers.forEach((layer, li) => {
      const x = LEFT + li * (NODE_SIZE + COLUMN_GAP);
      colX.push(x);
      const lh = layer.length * NODE_SIZE + (layer.length - 1) * NODE_GAP;
      const y0 = TOP + (innerH - lh) / 2;
      layer.forEach((n, i) => {
        pos[n.id] = { x: x + NODE_SIZE / 2, y: y0 + i * (NODE_SIZE + NODE_GAP) + NODE_SIZE / 2 };
      });
    });
    return { width, height: Math.max(height, 200), pos, colX, ns: NODE_SIZE };
  }, [layers, availWidth, availHeight]);
  const NODE_SIZE = geometry.ns;

  const linkPaths = useMemo(
    () =>
      links.map((link) => {
        const s = geometry.pos[link.source];
        const t = geometry.pos[link.dest];
        if (!s || !t) return null;
        const sx = s.x + NODE_SIZE / 2 - 1;
        const tx = t.x - NODE_SIZE / 2 + 1;
        const mid = (sx + tx) / 2;
        const path = `M${sx},${s.y} C${mid},${s.y} ${mid},${t.y} ${tx},${t.y}`;
        const width = clamp(Math.abs(link.weight) * 2 + 0.5, 0.5, 8);
        return { ...link, path, width, color: valueToHex(link.weight) };
      }),
    [links, geometry],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setEditing(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const relPos = (e: React.MouseEvent) => {
    const svg = (e.currentTarget as SVGElement).ownerSVGElement as SVGSVGElement;
    const rect = svg.getBoundingClientRect();
    const k = svg.clientWidth / (rect.width || svg.clientWidth || 1);
    return { x: (e.clientX - rect.left) * k, y: (e.clientY - rect.top) * k };
  };

  return (
    <div className="relative">
      <div className="relative mx-auto" style={{ width: geometry.width, height: geometry.height }}>
        <svg width={geometry.width} height={geometry.height} className="block absolute inset-0">
          {/* Links */}
          <g>
            {linkPaths.map(
              (lp) =>
                lp && (
                  <g key={`${lp.source}-${lp.dest}`}>
                    <path
                      d={lp.path}
                      fill="none"
                      className="link-base"
                      stroke={lp.dead ? "#2A2D31" : lp.color}
                      strokeWidth={lp.width}
                      strokeOpacity={lp.dead ? 0.4 : 0.85}
                    />
                    {isPlaying && !lp.dead && (
                      <path
                        d={lp.path}
                        fill="none"
                        className={"link-flow " + (lp.weight < 0 ? "neg" : "")}
                        stroke="#F4FFD6"
                        strokeOpacity={clamp(Math.abs(lp.weight) * 0.35, 0.15, 0.75)}
                        strokeWidth={Math.max(1, lp.width * 0.5)}
                        strokeLinecap="round"
                      />
                    )}
                    <path
                      d={lp.path}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={Math.max(lp.width + 4, 8)}
                      style={{ cursor: "pointer" }}
                      onMouseMove={(e) => setHovered({ type: "weight", value: lp.weight, ...relPos(e) })}
                      onMouseLeave={() => setHovered(null)}
                      onClick={(e) =>
                        setEditing({ kind: "weight", source: lp.source, dest: lp.dest, value: lp.weight, ...relPos(e) })
                      }
                    />
                  </g>
                ),
            )}
          </g>

          {/* Nodes */}
          {layers.map((layer, li) => (
            <g key={li}>
              {layer.map((node) => {
                const pos = geometry.pos[node.id];
                if (!pos) return null;
                const isInput = li === 0;
                const isOutput = li === layers.length - 1;
                const selected = selectedNodeId === node.id;
                const boundary = boundaries[node.id];
                return (
                  <g
                    key={node.id}
                    className="node-g"
                    style={{ transform: `translate(${pos.x - NODE_SIZE / 2}px,${pos.y - NODE_SIZE / 2}px)` }}
                  >
                   <g className="node-enter">
                   <g
                    className={"node-card " + (isPlaying && isOutput ? "training-glow" : "")}
                    onMouseEnter={() => onSelectNode(node.id)}
                    onMouseLeave={() => onSelectNode(null)}
                    style={{ cursor: "pointer" }}
                   >
                    {/* Round neuron: the boundary heatmap is clipped to a disc inside a ring. */}
                    <clipPath id={`nclip-${node.id}`}>
                      <circle cx={NODE_SIZE / 2} cy={NODE_SIZE / 2} r={NODE_SIZE / 2 - 3} />
                    </clipPath>
                    <circle
                      cx={NODE_SIZE / 2}
                      cy={NODE_SIZE / 2}
                      r={NODE_SIZE / 2}
                      fill="#1A1C1F"
                      stroke={selected ? "#C6F432" : "rgba(242,243,245,0.28)"}
                      strokeWidth={selected ? 2 : 1}
                    />
                    {boundary && (
                      <foreignObject x={2} y={2} width={NODE_SIZE - 4} height={NODE_SIZE - 4} clipPath={`url(#nclip-${node.id})`}>
                        <Heatmap data={boundary} size={NODE_SIZE - 4} xDomain={xDomain} yDomain={yDomain} showPoints={false} />
                      </foreignObject>
                    )}
                   </g>
                    {!isInput && (
                      <circle
                        cx={NODE_SIZE * 0.146}
                        cy={NODE_SIZE * 0.854}
                        r={4}
                        fill={valueToHex(node.bias)}
                        stroke="rgba(242,243,245,0.3)"
                        style={{ transition: "fill .5s ease" }}
                        onMouseMove={(e) => {
                          e.stopPropagation();
                          setHovered({ type: "bias", value: node.bias, ...relPos(e) });
                        }}
                        onMouseLeave={() => setHovered(null)}
                        onClick={(e) => setEditing({ kind: "bias", id: node.id, value: node.bias, ...relPos(e) })}
                      />
                    )}
                    {isInput && (
                      <text x={-8} y={NODE_SIZE / 2 + 4} textAnchor="end" fontSize={13} fill="rgba(242,243,245,0.82)">
                        {featureLabels[node.id] ?? node.id}
                      </text>
                    )}
                    {isOutput && (
                      <text x={NODE_SIZE + 8} y={NODE_SIZE / 2 + 4} textAnchor="start" fontSize={13} fill="rgba(242,243,245,0.82)">
                        output
                      </text>
                    )}
                   </g>
                  </g>
                );
              })}
            </g>
          ))}
        </svg>

        {/* Plus / minus controls per hidden layer */}
        {layers.slice(1, -1).map((layer, idx) => {
          const li = idx + 1;
          return (
            <div
              key={li}
              className="absolute flex flex-col items-center animate-fade-in"
              style={{ left: geometry.colX[li] + NODE_SIZE / 2, top: 0, transform: "translateX(-50%)" }}
            >
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-label={`add neuron to layer ${li}`}
                  className="w-6 h-6 rounded-full border border-[rgba(242,243,245,0.18)] bg-[rgba(17,18,20,0.6)] hover:border-accent-500 hover:text-accent-100 text-pg-muted text-[15px] leading-none flex items-center justify-center disabled:opacity-30"
                  onClick={() => onAddNeuron(li - 1)}
                  disabled={layer.length >= 8}
                >
                  +
                </button>
                <button
                  type="button"
                  aria-label={`remove neuron from layer ${li}`}
                  className="w-6 h-6 rounded-full border border-[rgba(242,243,245,0.18)] bg-[rgba(17,18,20,0.6)] hover:border-accent-500 hover:text-accent-100 text-pg-muted text-[15px] leading-none flex items-center justify-center disabled:opacity-30"
                  onClick={() => onRemoveNeuron(li - 1)}
                  disabled={layer.length <= 1}
                >
                  −
                </button>
              </div>
              <div className="text-[12px] uppercase tracking-[0.06em] text-pg-dim mt-1 whitespace-nowrap">
                {layer.length} neuron{layer.length !== 1 ? "s" : ""}
              </div>
            </div>
          );
        })}

        {hovered && !editing && (
          <div
            className="absolute pointer-events-none bg-ash-950/95 border border-[rgba(242,243,245,0.18)] text-pg-text text-[13.5px] px-2 py-1 rounded-sm shadow-lg z-10 animate-fade-in"
            style={{ left: hovered.x + 14, top: hovered.y - 12, whiteSpace: "nowrap" }}
          >
            {hovered.type}: {hovered.value.toFixed(3)} <span className="text-pg-dim">(click to edit)</span>
          </div>
        )}

        {editing && (
          <ParamEditor
            editing={editing}
            onClose={() => setEditing(null)}
            onApply={(v) => {
              if (editing.kind === "weight") onEditWeight(editing.source, editing.dest, v);
              else onEditBias(editing.id, v);
              setEditing(null);
            }}
          />
        )}
      </div>

      {/* Layer count controls */}
      <div className="flex items-center gap-2 mt-2">
        <button
          type="button"
          onClick={onAddLayer}
          className="btn"
          disabled={layers.length - 2 >= 6}
        >
          + Add layer
        </button>
        <button
          type="button"
          onClick={onRemoveLayer}
          className="btn"
          disabled={layers.length - 2 <= 0}
        >
          − Remove layer
        </button>
        <span className="text-[13px] text-pg-dim ml-1">
          {layers.length - 2} hidden layer{layers.length - 2 !== 1 ? "s" : ""}
          {features.length > 0 && (
            <>
              {" "}
              ({features.length} feature{features.length !== 1 ? "s" : ""})
            </>
          )}
        </span>
      </div>
    </div>
  );
}

function ParamEditor({
  editing,
  onClose,
  onApply,
}: {
  editing: Editing;
  onClose: () => void;
  onApply: (v: number) => void;
}) {
  const [val, setVal] = useState(editing.value.toFixed(3));
  const num = Number(val);
  const valid = val.trim() !== "" && Number.isFinite(num);
  return (
    <div
      className="absolute z-20 bg-pg-raised border border-[rgba(242,243,245,0.18)] rounded-sm shadow-lg shadow-black/50 p-2 w-52 animate-scale-in"
      style={{ left: editing.x + 10, top: Math.max(editing.y - 20, 0) }}
    >
      <div className="text-[13.5px] text-pg-muted mb-1">
        {editing.kind === "weight" ? `Weight ${editing.source} → ${editing.dest}` : `Bias of node ${editing.id}`}
      </div>
      <input
        autoFocus
        className="input w-full font-mono"
        value={val}
        onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && valid) onApply(num);
        }}
      />
      <div className="flex gap-2 mt-2">
        <button type="button" className="btn flex-1" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn-primary flex-1" disabled={!valid} onClick={() => onApply(num)}>
          Apply
        </button>
      </div>
    </div>
  );
}
