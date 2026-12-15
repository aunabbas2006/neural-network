import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api/client";
import type {
  Activation,
  BoundaryResponse,
  ClassificationDataset,
  Config,
  FeatureKey,
  ParamsPayload,
  Point,
  PredictResponse,
  Problem,
  Regularization,
  RegressionDataset,
  Snapshot,
} from "./api/types";
import { CheckpointsPanel, shapeKey } from "./components/CheckpointsPanel";
import type { Checkpoint } from "./components/CheckpointsPanel";
import { Controls } from "./components/Controls";
import { DataStudio } from "./components/DataStudio";
import { DatasetSelector, DATASET_LABELS } from "./components/DatasetSelector";
import { FeatureSelector, FEATURE_LABELS } from "./components/FeatureSelector";
import { Heatmap } from "./components/Heatmap";
import { LabPanel } from "./components/LabPanel";
import type { SweepResult } from "./components/LabPanel";
import { LossChart } from "./components/LossChart";
import { MetricsPanel } from "./components/MetricsPanel";
import { NetworkGraph } from "./components/NetworkGraph";
import { RunsPanel } from "./components/RunsPanel";
import type { RunRecord } from "./components/RunsPanel";
import { Modal, Slider, Tabs, Toasts } from "./components/ui";
import { useAnimatedNumber } from "./util/hooks";
import type { Toast } from "./components/ui";
import { buildAllThumbnails } from "./util/datasets";
import { debounce } from "./util/debounce";
import { downloadBlob, uid, usePersistentState } from "./util/hooks";
import { computeMetrics, errorIndices } from "./util/metrics";

const HEATMAP_DENSITY = 30;
const BOUNDARY_REFRESH_EVERY = 4;
const MAX_HISTORY = 1500;
const RUN_COLORS = ["#C6F432", "#8B7CFF", "#F2F3F5", "#4FD1C5", "#FF6B6B", "#FFC857", "#5B8CFF", "#FF8AD8"];

const DEFAULT_CONFIG: Config = {
  dataset: "circle",
  regDataset: "reg-plane",
  problem: "classification",
  noise: 0,
  percTrainData: 50,
  activation: "tanh",
  regularization: "none",
  initZero: false,
  networkShape: [4, 2],
  features: ["x", "y"],
};

type Tab = "metrics" | "lab" | "runs" | "saves";

function emptyBoundaries(): BoundaryResponse {
  return { density: HEATMAP_DENSITY, xDomain: [-6, 6], yDomain: [-6, 6], boundaries: {} };
}

function downsample(values: number[], max = 300): number[] {
  if (values.length <= max) return values;
  const out: number[] = [];
  const step = values.length / max;
  for (let i = 0; i < max; i++) out.push(values[Math.floor(i * step)]);
  out.push(values[values.length - 1]);
  return out;
}

function describeRun(c: Config, lr: number): string {
  const ds = c.customData ? "custom" : c.problem === "classification" ? DATASET_LABELS[c.dataset] : DATASET_LABELS[c.regDataset];
  return `${ds} · [${c.networkShape.join(",")}] ${c.activation} · lr ${lr}`;
}

function paramsFromSnapshot(s: Snapshot): ParamsPayload {
  return {
    links: s.links.map((l) => ({ source: l.source, dest: l.dest, weight: l.weight })),
    biases: s.layers.slice(1).flat().map((n) => ({ id: n.id, bias: n.bias })),
    iter: s.iter,
  };
}

export default function App() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [boundaries, setBoundaries] = useState<BoundaryResponse>(emptyBoundaries);
  const [trainData, setTrainData] = useState<Point[]>([]);
  const [testData, setTestData] = useState<Point[]>([]);
  const [preds, setPreds] = useState<PredictResponse | null>(null);
  const [showTestData, setShowTestData] = useState(false);
  const [discretize, setDiscretize] = useState(false);
  const [highlightErrors, setHighlightErrors] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [lossHistory, setLossHistory] = useState<Array<[number, number]>>([]);
  const [batchSize, setBatchSize] = useState(10);
  const [learningRate, setLearningRate] = useState(0.03);
  const [regularizationRate, setRegularizationRate] = useState(0);
  const [config, setConfig] = useState<Config>(DEFAULT_CONFIG);
  const [speed, setSpeed] = useState(1);
  const [targetLoss, setTargetLoss] = useState(0);
  const [maxEpochs, setMaxEpochs] = useState(0);
  const [tab, setTab] = useState<Tab>("metrics");
  const [studioOpen, setStudioOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [checkpoints, setCheckpoints] = usePersistentState<Checkpoint[]>("nnp.checkpoints", []);
  const [runs, setRuns] = usePersistentState<RunRecord[]>("nnp.runs", []);

  const sessionId = snapshot?.sessionId;
  const playStateRef = useRef({ playing: false, sinceBoundary: 0 });
  const stepInFlightRef = useRef(false);
  const exportPngRef = useRef<(() => string) | null>(null);
  const thumbnails = useMemo(() => buildAllThumbnails(), []);

  const hyperRef = useRef({ learningRate, regularizationRate, batchSize, discretize, speed, targetLoss, maxEpochs });
  useEffect(() => {
    hyperRef.current = { learningRate, regularizationRate, batchSize, discretize, speed, targetLoss, maxEpochs };
  }, [learningRate, regularizationRate, batchSize, discretize, speed, targetLoss, maxEpochs]);

  // latest values needed when archiving a run
  const runStateRef = useRef({ snapshot, lossHistory, config, learningRate });
  useEffect(() => {
    runStateRef.current = { snapshot, lossHistory, config, learningRate };
  }, [snapshot, lossHistory, config, learningRate]);

  // ----- toasts --------------------------------------------------------
  const toast = useCallback((text: string, kind: Toast["kind"] = "info") => {
    const id = uid();
    setToasts((t) => [...t.slice(-3), { id, kind, text }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 6000 : 3200);
  }, []);
  const setError = useCallback((msg: string) => toast(msg, "error"), [toast]);

  // ----- session bootstrap -------------------------------------------
  useEffect(() => {
    let cancelled = false;
    api
      .createSession(DEFAULT_CONFIG)
      .then(async (snap) => {
        if (cancelled) return;
        setConnected(true);
        applySnapshot(snap, true);
        await refreshViews(snap.sessionId, false);
      })
      .catch((e) => {
        if (cancelled) return;
        setConnected(false);
        setError(`Backend unreachable — ${e.message}`);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applySnapshot = useCallback((snap: Snapshot, isFresh: boolean) => {
    setSnapshot(snap);
    setConfig(snap.config);
    if (snap.trainData) setTrainData(snap.trainData);
    if (snap.testData) setTestData(snap.testData);
    if (isFresh) setLossHistory([[snap.lossTrain, snap.lossTest]]);
    else
      setLossHistory((prev) => {
        const next = [...prev, [snap.lossTrain, snap.lossTest] as [number, number]];
        return next.length > MAX_HISTORY ? next.filter((_, i) => i % 2 === 0 || i === next.length - 1) : next;
      });
  }, []);

  /** Refresh decision boundaries and per-point predictions. */
  const refreshViews = useCallback(
    async (id: string, disc?: boolean) => {
      try {
        const [b, p] = await Promise.all([
          api.boundary(id, { density: HEATMAP_DENSITY, discretize: disc ?? hyperRef.current.discretize }),
          api.predict(id),
        ]);
        setBoundaries(b);
        setPreds(p);
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [setError],
  );

  const debouncedRefresh = useMemo(() => debounce((id: string) => void refreshViews(id), 80), [refreshViews]);

  // ----- run archive ------------------------------------------------
  const archiveRun = useCallback(
    (force = false) => {
      const { snapshot: s, lossHistory: h, config: c, learningRate: lr } = runStateRef.current;
      if (!s || (s.iter < 3 && !force) || h.length < 2) return false;
      const rec: RunRecord = {
        id: uid(),
        label: describeRun(c, lr),
        color: RUN_COLORS[Math.floor(Math.random() * RUN_COLORS.length)],
        createdAt: Date.now(),
        epochs: s.iter,
        finalTrain: s.lossTrain,
        finalTest: s.lossTest,
        curve: downsample(h.map((x) => x[1])),
      };
      setRuns((prev) => {
        const color = RUN_COLORS[prev.length % RUN_COLORS.length];
        return [{ ...rec, color }, ...prev].slice(0, 12);
      });
      return true;
    },
    [setRuns],
  );

  function pause() {
    playStateRef.current.playing = false;
    setIsPlaying(false);
  }

  // ----- config mutations -------------------------------------------
  const reconfigure = useCallback(
    async (patch: Partial<Config>) => {
      if (!sessionId) return null;
      pause();
      archiveRun();
      try {
        const snap = await api.configure(sessionId, patch);
        applySnapshot(snap, true);
        await refreshViews(snap.sessionId);
        return snap;
      } catch (e) {
        setError((e as Error).message);
        return null;
      }
    },
    [sessionId, applySnapshot, refreshViews, archiveRun, setError],
  );

  const regenerateData = useCallback(async () => {
    if (!sessionId) return;
    pause();
    archiveRun();
    try {
      const snap = await api.regenerateData(sessionId);
      applySnapshot(snap, true);
      await refreshViews(snap.sessionId);
      toast("Fresh data sampled");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [sessionId, applySnapshot, refreshViews, archiveRun, setError, toast]);

  const reset = useCallback(async () => {
    if (!sessionId) return;
    pause();
    archiveRun();
    try {
      const snap = await api.buildNetwork(sessionId);
      applySnapshot(snap, true);
      await refreshViews(snap.sessionId);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [sessionId, applySnapshot, refreshViews, archiveRun, setError]);

  // ----- play / step ------------------------------------------------
  const stepOnce = useCallback(async (): Promise<Snapshot | null> => {
    if (!sessionId || stepInFlightRef.current) return null;
    stepInFlightRef.current = true;
    try {
      const h = hyperRef.current;
      const snap = await api.train(sessionId, {
        epochs: h.speed,
        learningRate: h.learningRate,
        regularizationRate: h.regularizationRate,
        batchSize: h.batchSize,
      });
      applySnapshot(snap, false);
      playStateRef.current.sinceBoundary++;
      if (playStateRef.current.sinceBoundary >= BOUNDARY_REFRESH_EVERY) {
        playStateRef.current.sinceBoundary = 0;
        await refreshViews(sessionId);
      }
      return snap;
    } catch (e) {
      pause();
      setError((e as Error).message);
      return null;
    } finally {
      stepInFlightRef.current = false;
    }
  }, [sessionId, applySnapshot, refreshViews, setError]);

  const playLoop = useCallback(async () => {
    while (playStateRef.current.playing) {
      const snap = await stepOnce();
      if (!snap) {
        await new Promise((r) => setTimeout(r, 30));
        continue;
      }
      const { targetLoss: tl, maxEpochs: me } = hyperRef.current;
      if (tl > 0 && snap.lossTest <= tl) {
        pause();
        toast(`🎯 Target reached: test loss ${snap.lossTest.toFixed(4)} at epoch ${snap.iter}`, "success");
      } else if (me > 0 && snap.iter >= me) {
        pause();
        toast(`Stopped at epoch ${snap.iter} (limit ${me})`, "success");
      } else if (!Number.isFinite(snap.lossTest)) {
        pause();
        toast("Training diverged (loss is NaN). Try a smaller learning rate.", "error");
      }
    }
    if (sessionId) await refreshViews(sessionId);
  }, [stepOnce, toast, sessionId, refreshViews]);

  const playPause = useCallback(() => {
    if (playStateRef.current.playing) {
      pause();
    } else {
      playStateRef.current.playing = true;
      setIsPlaying(true);
      void playLoop();
    }
  }, [playLoop]);

  useEffect(() => {
    return () => {
      playStateRef.current.playing = false;
      if (sessionId) api.deleteSession(sessionId).catch(() => undefined);
    };
  }, [sessionId]);

  const onStep = useCallback(async () => {
    pause();
    await stepOnce();
    if (sessionId) await refreshViews(sessionId);
  }, [stepOnce, sessionId, refreshViews]);

  // ----- UI handlers ------------------------------------------------
  const onToggleFeature = (key: FeatureKey) => {
    const isOn = config.features.includes(key);
    const next = isOn ? config.features.filter((f) => f !== key) : [...config.features, key];
    if (next.length === 0) {
      setError("At least one feature must remain enabled.");
      return;
    }
    void reconfigure({ features: next });
  };
  const onAddNeuron = (idx: number) => {
    const shape = [...config.networkShape];
    if (shape[idx] >= 8) return;
    shape[idx]++;
    void reconfigure({ networkShape: shape });
  };
  const onRemoveNeuron = (idx: number) => {
    const shape = [...config.networkShape];
    if (shape[idx] <= 1) return;
    shape[idx]--;
    void reconfigure({ networkShape: shape });
  };

  const onEditWeight = async (source: string, dest: string, weight: number) => {
    if (!sessionId) return;
    pause();
    try {
      const snap = await api.setWeight(sessionId, { source, dest, weight });
      applySnapshot(snap, false);
      await refreshViews(sessionId);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const onEditBias = async (id: string, bias: number) => {
    if (!sessionId) return;
    pause();
    try {
      const snap = await api.setBias(sessionId, { id, bias });
      applySnapshot(snap, false);
      await refreshViews(sessionId);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // ----- custom data -----------------------------------------------
  const applyCustomData = async (points: Point[] | null) => {
    if (!sessionId) return;
    pause();
    archiveRun();
    try {
      const snap = await api.setCustomData(sessionId, points);
      applySnapshot(snap, true);
      await refreshViews(sessionId);
      setStudioOpen(false);
      toast(points ? `Training on ${points.length} hand-drawn points` : "Back to the built-in dataset", "success");
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // ----- checkpoints -------------------------------------------------
  const saveCheckpoint = useCallback(() => {
    if (!snapshot) return;
    const cp: Checkpoint = {
      id: uid(),
      name: `Epoch ${snapshot.iter} · ${describeRun(config, learningRate)}`,
      createdAt: Date.now(),
      iter: snapshot.iter,
      lossTrain: snapshot.lossTrain,
      lossTest: snapshot.lossTest,
      config,
      params: paramsFromSnapshot(snapshot),
      learningRate,
    };
    setCheckpoints((prev) => [cp, ...prev].slice(0, 20));
    toast(`Checkpoint saved at epoch ${snapshot.iter}`, "success");
  }, [snapshot, config, learningRate, setCheckpoints, toast]);

  const restoreModel = async (cfg: Config, params: ParamsPayload, lr: number | undefined, label: string) => {
    if (!sessionId) return;
    pause();
    archiveRun();
    try {
      const needsRebuild = shapeKey(cfg) !== shapeKey(config) || cfg.activation !== config.activation || cfg.regularization !== config.regularization;
      // Rebuild the topology first when the checkpoint was taken on a different network.
      const rebuilt = needsRebuild
        ? await api.configure(sessionId, {
            problem: cfg.problem,
            activation: cfg.activation,
            regularization: cfg.regularization,
            networkShape: cfg.networkShape,
            features: cfg.features,
          })
        : null;
      const snap = await api.loadParams(sessionId, params);
      applySnapshot({ ...snap, trainData: rebuilt?.trainData, testData: rebuilt?.testData }, true);
      if (lr) setLearningRate(lr);
      await refreshViews(sessionId);
      toast(`Restored ${label}`, "success");
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const exportModel = () => {
    if (!snapshot) return;
    const payload = {
      format: "nn-playground-model",
      version: 1,
      exportedAt: new Date().toISOString(),
      config,
      learningRate,
      batchSize,
      regularizationRate,
      iter: snapshot.iter,
      lossTrain: snapshot.lossTrain,
      lossTest: snapshot.lossTest,
      params: paramsFromSnapshot(snapshot),
    };
    downloadBlob(`nn-model-epoch${snapshot.iter}.json`, new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    toast("Model exported", "success");
  };

  const importModel = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      if (data.format !== "nn-playground-model" || !data.config || !data.params) throw new Error("Not a playground model file");
      if (data.batchSize) setBatchSize(data.batchSize);
      if (typeof data.regularizationRate === "number") setRegularizationRate(data.regularizationRate);
      await restoreModel(data.config, data.params, data.learningRate, file.name);
    } catch (e) {
      setError(`Import failed: ${(e as Error).message}`);
    }
  };

  const exportPng = () => {
    const fn = exportPngRef.current;
    if (!fn) return;
    const url = fn();
    fetch(url)
      .then((r) => r.blob())
      .then((b) => downloadBlob(`decision-boundary-epoch${snapshot?.iter ?? 0}.png`, b));
    toast("Boundary image saved", "success");
  };

  const applySweep = async (r: SweepResult) => {
    setLearningRate(r.learningRate);
    const snap = await reconfigure({ activation: r.activation, networkShape: r.networkShape });
    if (snap) toast(`Applied [${r.networkShape.join(",")}] ${r.activation}, lr ${r.learningRate} — press play!`, "success");
  };

  // ----- keyboard shortcuts --------------------------------------------
  const shortcutRef = useRef<Record<string, () => void>>({});
  shortcutRef.current = {
    " ": playPause,
    s: () => void onStep(),
    r: () => void reset(),
    c: saveCheckpoint,
    d: () => setStudioOpen(true),
    g: () => void regenerateData(),
    "1": () => setTab("metrics"),
    "2": () => setTab("lab"),
    "3": () => setTab("runs"),
    "4": () => setTab("saves"),
    "?": () => setHelpOpen((v) => !v),
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const fn = shortcutRef.current[e.key.toLowerCase()] ?? shortcutRef.current[e.key];
      if (fn) {
        e.preventDefault();
        fn();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ----- derived ----------------------------------------------------
  const xDomain: [number, number] = boundaries.xDomain ?? [-6, 6];
  const yDomain: [number, number] = boundaries.yDomain ?? [-6, 6];
  const outputId = snapshot && snapshot.layers.length ? snapshot.layers[snapshot.layers.length - 1][0].id : null;
  const mainBoundaryId = selectedNodeId ?? outputId;
  const mainBoundary = mainBoundaryId ? boundaries.boundaries[mainBoundaryId] : undefined;

  const trainMetrics = useMemo(() => (preds ? computeMetrics(trainData, preds.train, config.problem) : null), [preds, trainData, config.problem]);
  const testMetrics = useMemo(() => (preds ? computeMetrics(testData, preds.test, config.problem) : null), [preds, testData, config.problem]);
  const trainErrors = useMemo(() => (preds && highlightErrors ? errorIndices(trainData, preds.train, config.problem) : undefined), [preds, trainData, config.problem, highlightErrors]);
  const testErrors = useMemo(() => (preds && highlightErrors ? errorIndices(testData, preds.test, config.problem) : undefined), [preds, testData, config.problem, highlightErrors]);


  const liveRun = useMemo(
    () => ({
      label: describeRun(config, learningRate),
      curve: downsample(lossHistory.map((h) => h[1])),
      epochs: snapshot?.iter ?? 0,
      finalTest: snapshot?.lossTest ?? 0,
    }),
    [config, learningRate, lossHistory, snapshot],
  );

  const customActive = !!config.customData;
  const allPoints = useMemo(() => [...trainData, ...testData], [trainData, testData]);

  // ----- render -----------------------------------------------------
  const [stageRef, stageSize] = useElementSize<HTMLDivElement>();
  // The screen is laid out on a 1440×810 design frame and zoomed to fit the window.
  const vp = useViewport();
  const zoom = Math.max(0.75, Math.min(1.6, Math.min(vp.w / 1440, vp.h / 810)));
  const frameW = vp.w / zoom;
  const frameH = vp.h / zoom;
  const heatSize = Math.round(Math.max(200, Math.min(326, frameH - 432)));

  return (
    <div className="relative h-screen overflow-hidden text-pg-text">
      <div className="scene" />
      <div className="relative z-10 grid grid-rows-[56px_minmax(0,1fr)_88px] gap-3 p-3" style={{ zoom, width: frameW, height: frameH }}>
        <TopBar
          problem={config.problem}
          onProblem={(p: Problem) => void reconfigure({ problem: p })}
          onHelp={() => setHelpOpen(true)}
          onDraw={() => setStudioOpen(true)}
          connected={connected}
        />

        <div className="min-h-0 grid grid-cols-[232px_minmax(0,1fr)_360px] gap-3">
          {/* ---------- Left rail: data + inputs ---------- */}
          <aside className="pane min-h-0 overflow-y-auto thin-scroll px-4 py-4 flex flex-col gap-4 rise" style={{ animationDelay: ".25s" }}>
            <SectionHead n="01" title="Data" delay={0.39} />
            <DatasetSelector
              problem={config.problem}
              classificationDataset={config.dataset}
              regressionDataset={config.regDataset}
              customActive={customActive}
              customPoints={allPoints}
              onSelectClassification={(k: ClassificationDataset) => void reconfigure({ dataset: k })}
              onSelectRegression={(k: RegressionDataset) => void reconfigure({ regDataset: k })}
              onOpenStudio={() => setStudioOpen(true)}
              thumbnails={thumbnails}
            />
            <Slider
              label={`Train ratio · ${config.percTrainData}%`}
              value={config.percTrainData}
              min={10}
              max={90}
              onChange={(p) => {
                setConfig((c) => ({ ...c, percTrainData: p }));
                void reconfigure({ percTrainData: p });
              }}
            />
            <Slider
              label={`Noise · ${config.noise}`}
              value={config.noise}
              min={0}
              max={50}
              onChange={(n) => {
                setConfig((c) => ({ ...c, noise: n }));
                void reconfigure({ noise: n });
              }}
            />
            <button type="button" onClick={() => void regenerateData()} disabled={customActive} className="btn w-full">
              Regenerate data
            </button>
            <div className="h-px bg-[rgba(242,243,245,0.12)]" />
            <SectionHead n="02" title="Inputs" delay={0.47} />
            <FeatureSelector
              active={config.features}
              boundaries={boundaries.boundaries}
              onToggle={onToggleFeature}
              xDomain={xDomain}
              yDomain={yDomain}
            />
          </aside>

          {/* ---------- Centre stage: network + insights ---------- */}
          <section className="relative min-h-0 min-w-0 flex flex-col gap-3">
            <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className={"forge-disc " + (isPlaying ? "hot" : "")} />
              <div className="relative flex items-start justify-between gap-4 px-1">
                <div className="flex items-center gap-3">
                  <SectionHead n="03" title="Network" delay={0.55} />
                  {isPlaying && (
                    <span className="flex items-center gap-1.5 text-[12.5px] uppercase tracking-[0.06em] text-accent-300 animate-fade-in">
                      <span className="w-1.5 h-1.5 rounded-full bg-accent-400 animate-ping" /> training
                    </span>
                  )}
                </div>
                {snapshot && (
                  <div className="mask">
                    <div className="m-down num text-[22px] text-pg-text/90 tracking-[-0.01em]" style={{ animationDelay: ".45s" }}>
                      {snapshot.layers.map((l) => l.length).join(" · ")}
                    </div>
                  </div>
                )}
              </div>
              <div ref={stageRef} className="relative flex-1 min-h-0 overflow-auto thin-scroll mt-2 flex">
                {snapshot ? (
                  <div className="m-auto">
                  <NetworkGraph
                    layers={snapshot.layers}
                    links={snapshot.links}
                    boundaries={boundaries.boundaries}
                    xDomain={xDomain}
                    yDomain={yDomain}
                    features={config.features}
                    isPlaying={isPlaying}
                    availWidth={stageSize.w - 8}
                    availHeight={stageSize.h - 48}
                    onAddLayer={() => config.networkShape.length < 6 && void reconfigure({ networkShape: [...config.networkShape, 2] })}
                    onRemoveLayer={() => config.networkShape.length > 0 && void reconfigure({ networkShape: config.networkShape.slice(0, -1) })}
                    onAddNeuron={onAddNeuron}
                    onRemoveNeuron={onRemoveNeuron}
                    selectedNodeId={selectedNodeId}
                    onSelectNode={setSelectedNodeId}
                    onEditWeight={(s, d, w) => void onEditWeight(s, d, w)}
                    onEditBias={(id, b) => void onEditBias(id, b)}
                    featureLabels={FEATURE_LABELS}
                  />
                  </div>
                ) : (
                  connected === false && (
                    <p className="text-[15px] text-pg-muted max-w-sm mx-auto mt-24 text-center">
                      Can&apos;t reach the Java backend. Start it with <code className="text-accent-300">backend/run.bat</code>, then reload.
                    </p>
                  )
                )}
              </div>
            </div>

            <div className="pane h-[clamp(190px,34%,262px)] shrink-0 flex flex-col px-4 pt-1 pb-3 rise" style={{ animationDelay: ".6s" }}>
              <Tabs<Tab>
                value={tab}
                onChange={setTab}
                tabs={[
                  { key: "metrics", label: "Metrics" },
                  { key: "lab", label: "Tuning" },
                  { key: "runs", label: "Runs", badge: runs.length },
                  { key: "saves", label: "Checkpoints", badge: checkpoints.length },
                ]}
              />
              <div className="flex-1 min-h-0 overflow-y-auto thin-scroll pt-3 pr-1 animate-fade-in" key={tab}>
                {tab === "metrics" && (
                  <MetricsPanel
                    train={trainMetrics}
                    test={testMetrics}
                    highlightErrors={highlightErrors}
                    onHighlightErrors={setHighlightErrors}
                  />
                )}
                {tab === "lab" && (
                  <LabPanel
                    baseConfig={config}
                    customPoints={customActive ? allPoints : null}
                    batchSize={batchSize}
                    regularizationRate={regularizationRate}
                    onApply={(r) => void applySweep(r)}
                    onError={setError}
                  />
                )}
                {tab === "runs" && (
                  <RunsPanel
                    runs={runs}
                    live={liveRun}
                    onDelete={(id) => setRuns((r) => r.filter((x) => x.id !== id))}
                    onClear={() => setRuns([])}
                    onArchiveNow={() => {
                      if (archiveRun(true)) toast("Run archived", "success");
                      else toast("Train a few epochs first");
                    }}
                  />
                )}
                {tab === "saves" && (
                  <CheckpointsPanel
                    checkpoints={checkpoints}
                    onSave={saveCheckpoint}
                    onRestore={(c) => void restoreModel(c.config, c.params, c.learningRate, c.name)}
                    onDelete={(id) => setCheckpoints((cs) => cs.filter((c) => c.id !== id))}
                    onExportModel={exportModel}
                    onImportModel={(f) => void importModel(f)}
                    onExportPng={exportPng}
                  />
                )}
              </div>
            </div>
          </section>

          {/* ---------- Right column: output ---------- */}
          <aside className="pane min-h-0 overflow-y-auto thin-scroll px-4 py-4 flex flex-col gap-3 rise" style={{ animationDelay: ".35s" }}>
            <div className="flex items-center justify-between">
              <SectionHead n="04" title="Output" delay={0.63} />
              <span className="text-[12px] uppercase tracking-[0.06em] text-pg-dim truncate">
                {selectedNodeId ? `Node ${selectedNodeId}` : "Whole network"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <LossStat label="Test loss" value={snapshot?.lossTest ?? 0} color="#F2F3F5" delay={0.73} />
              <LossStat label="Train loss" value={snapshot?.lossTrain ?? 0} color="#C6F432" delay={0.87} />
            </div>
            <LossChart history={lossHistory} width={326} height={46} />
            <div className="flex justify-center">
              <Heatmap
                data={mainBoundary}
                xDomain={xDomain}
                yDomain={yDomain}
                size={heatSize}
                trainData={trainData}
                testData={showTestData ? testData : undefined}
                trainErrors={trainErrors}
                testErrors={showTestData ? testErrors : undefined}
                discretize={discretize}
                showAxes
                probe
                exportRef={exportPngRef}
              />
            </div>
            <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.06em] text-pg-dim">
              <span>−1</span>
              <span className="flex-1 h-[3px] rounded-full" style={{ background: "linear-gradient(90deg,#8B7CFF,#1E2023,#C6F432)" }} />
              <span>+1</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-pg-muted">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={showTestData} onChange={(e) => setShowTestData(e.target.checked)} />
                <span>Test data</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={discretize}
                  onChange={(e) => {
                    const v = e.target.checked;
                    setDiscretize(v);
                    hyperRef.current.discretize = v;
                    if (sessionId) debouncedRefresh(sessionId);
                  }}
                />
                <span>Discretize</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={highlightErrors} onChange={(e) => setHighlightErrors(e.target.checked)} />
                <span>Errors</span>
              </label>
            </div>
          </aside>
        </div>

        <footer className="pane min-w-0 rise" style={{ animationDelay: ".5s" }}>
          <Controls
            isPlaying={isPlaying}
            iter={snapshot?.iter ?? 0}
            onPlayPause={playPause}
            onStep={() => void onStep()}
            onReset={() => void reset()}
            learningRate={learningRate}
            onLearningRate={setLearningRate}
            activation={config.activation}
            onActivation={(a: Activation) => void reconfigure({ activation: a })}
            regularization={config.regularization}
            onRegularization={(r: Regularization) => void reconfigure({ regularization: r })}
            regularizationRate={regularizationRate}
            onRegularizationRate={setRegularizationRate}
            batchSize={batchSize}
            onBatchSize={setBatchSize}
            speed={speed}
            onSpeed={setSpeed}
            targetLoss={targetLoss}
            onTargetLoss={setTargetLoss}
            maxEpochs={maxEpochs}
            onMaxEpochs={setMaxEpochs}
          />
        </footer>
      </div>

      <DataStudio
        open={studioOpen}
        problem={config.problem}
        initialPoints={allPoints}
        customActive={customActive}
        onClose={() => setStudioOpen(false)}
        onApply={(pts) => void applyCustomData(pts)}
        onUseBuiltIn={() => void applyCustomData(null)}
      />

      {helpOpen && <ShortcutsModal onClose={() => setHelpOpen(false)} />}
      <Toasts toasts={toasts} onDismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />
    </div>
  );
}

// ---------------------------------------------------------------------------

/** Measures an element's content box. */
function useElementSize<T extends HTMLElement>(): [React.RefObject<T>, { w: number; h: number }] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 800, h: 420 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}

function useViewport(): { w: number; h: number } {
  const [vp, setVp] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return vp;
}

function SectionHead({ n, title, delay = 0 }: { n: string; title: string; delay?: number }) {
  return (
    <div className="mask">
      <div className="m-down flex items-center gap-2.5" style={{ animationDelay: `${delay}s` }}>
        <span className="num text-[15px] text-accent-400">{n}</span>
        <span className="w-4 h-px bg-[rgba(242,243,245,0.4)]" />
        <h2 className="section-title">{title}</h2>
      </div>
    </div>
  );
}

function LossStat({ label, value, color, delay }: { label: string; value: number; color: string; delay: number }) {
  const v = useAnimatedNumber(value, 350);
  return (
    <div className="mask">
      <div className="m-up flex items-center gap-3" style={{ animationDelay: `${delay}s` }}>
        <span className="num text-[28px] tabular-nums" style={{ color }}>
          {Number.isFinite(v) ? v.toFixed(3) : "—"}
        </span>
        <span className="border-l border-[rgba(242,243,245,0.4)] pl-2.5 text-[12px] leading-tight uppercase tracking-[0.05em] text-[rgba(242,243,245,0.82)]">
          {label.split(" ")[0]}
          <br />
          {label.split(" ")[1]}
        </span>
      </div>
    </div>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 56 56" width={40} height={40} fill="none" stroke="#F2F3F5" strokeWidth={1.6} aria-hidden>
      <circle cx="28" cy="28" r="26" />
      <circle cx="28" cy="28" r="21" strokeWidth={0.8} strokeDasharray="1.5 3" />
      {/* three-node network glyph */}
      <circle cx="19" cy="22" r="3" fill="#F2F3F5" stroke="none" />
      <circle cx="19" cy="34" r="3" fill="#F2F3F5" stroke="none" />
      <circle cx="37" cy="28" r="4" fill="#C6F432" stroke="none" />
      <path d="M22 22.6L33.4 27M22 33.4L33.4 29" strokeWidth={1.2} />
      <path d="M17 42h22M20 45.5h16" strokeLinecap="round" />
    </svg>
  );
}

function TopBar({
  problem,
  onProblem,
  onHelp,
  onDraw,
  connected,
}: {
  problem: Problem;
  onProblem: (p: Problem) => void;
  onHelp: () => void;
  onDraw: () => void;
  connected: boolean | null;
}) {
  const links: Array<{ label: string; on: boolean; onClick: () => void }> = [
    { label: "Classification", on: problem === "classification", onClick: () => onProblem("classification") },
    { label: "Regression", on: problem === "regression", onClick: () => onProblem("regression") },
    { label: "Draw data", on: false, onClick: onDraw },
    { label: "Shortcuts", on: false, onClick: onHelp },
  ];
  return (
    <header className="relative flex items-center gap-4 px-2">
      <div className="absolute left-0 right-0 bottom-0 h-px header-sheen opacity-60" />
      <div className="rise" style={{ animationDelay: ".1s" }}>
        <Logo />
      </div>
      <div className="mask">
        <h1 className="m-down display text-[19px] leading-[1.15] whitespace-nowrap" style={{ animationDelay: ".39s", wordSpacing: ".12em" }}>
          Neural network playground
        </h1>
      </div>
      <span className="hidden xl:block text-[13px] text-[rgba(242,243,245,0.6)] whitespace-nowrap rise" style={{ animationDelay: ".45s" }}>
        Backprop, forged by hand in Java
      </span>
      <nav className="ml-auto flex items-center gap-[clamp(18px,3vw,52px)]">
        {links.map((l, i) => (
          <div key={l.label} className="mask">
            <button
              type="button"
              onClick={l.onClick}
              className={
                "m-down py-1.5 text-[13.5px] font-medium uppercase tracking-[0.04em] border-b transition-opacity hover:opacity-60 " +
                (l.on ? "border-accent-400 text-pg-text" : "border-transparent text-pg-text/90")
              }
              style={{ animationDelay: `${0.1 + i * 0.1}s` }}
            >
              {l.label}
            </button>
          </div>
        ))}
      </nav>
      <span
        className={"flex items-center gap-1.5 text-[12px] uppercase tracking-[0.06em] " + (connected === false ? "text-[#E3836B]" : "text-pg-dim")}
        title="Java backend status"
      >
        <span className={"w-1.5 h-1.5 rounded-full " + (connected === false ? "bg-[#B4472F]" : connected ? "bg-accent-400 shadow-[0_0_8px_rgba(198,244,50,0.9)]" : "bg-pg-dim")} />
        {connected === false ? "Offline" : connected ? "Backend" : "…"}
      </span>
    </header>
  );
}

function ShortcutsModal({ onClose }: { onClose: () => void }) {
  const rows: Array<[string, string]> = [
    ["Space", "Play / pause training"],
    ["S", "Single step"],
    ["R", "Reset network weights"],
    ["G", "Regenerate data"],
    ["C", "Save checkpoint"],
    ["D", "Draw your own data"],
    ["1 – 4", "Switch Metrics / Tuning / Runs / Checkpoints tab"],
    ["?", "Toggle this help"],
    ["Esc", "Close dialogs"],
  ];
  return (
    <Modal title="Keyboard shortcuts" onClose={onClose} width="max-w-md">
      <table className="w-full text-[15px]">
        <tbody>
          {rows.map(([k, d]) => (
            <tr key={k} className="border-b border-pg-border/40 last:border-0">
              <td className="py-1.5 text-pg-muted">{d}</td>
              <td className="py-1.5 text-right">
                <kbd className="font-mono text-[13.5px] px-1.5 py-0.5 rounded border border-pg-border bg-pg-raised text-pg-text">{k}</kbd>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}
