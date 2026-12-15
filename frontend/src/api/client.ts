import type { BoundaryResponse, Config, ParamsPayload, PredictResponse, Point, Snapshot } from "./types";

const BASE = "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(BASE + path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = (await res.json()) as { error?: string };
      if (body && body.error) detail = body.error;
    } catch {
      /* ignore */
    }
    throw new Error(`HTTP ${res.status}: ${detail}`);
  }
  return (await res.json()) as T;
}

export const api = {
  createSession: (config: Partial<Config>) =>
    request<Snapshot>("/sessions", {
      method: "POST",
      body: JSON.stringify(config ?? {}),
    }),
  deleteSession: (id: string) =>
    request<{ deleted: true }>(`/sessions/${id}`, { method: "DELETE" }),
  configure: (id: string, patch: Partial<Config>) =>
    request<Snapshot>(`/sessions/${id}/configure`, {
      method: "POST",
      body: JSON.stringify(patch),
    }),
  regenerateData: (id: string, patch?: Partial<Config>) =>
    request<Snapshot>(`/sessions/${id}/regenerate-data`, {
      method: "POST",
      body: JSON.stringify(patch ?? {}),
    }),
  buildNetwork: (id: string, patch?: Partial<Config>) =>
    request<Snapshot>(`/sessions/${id}/build-network`, {
      method: "POST",
      body: JSON.stringify(patch ?? {}),
    }),
  train: (
    id: string,
    body: {
      epochs: number;
      learningRate: number;
      regularizationRate: number;
      batchSize: number;
    },
  ) =>
    request<Snapshot>(`/sessions/${id}/train`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  boundary: (
    id: string,
    body: { density: number; discretize?: boolean; nodeIds?: string[] },
  ) =>
    request<BoundaryResponse>(`/sessions/${id}/boundary`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  setWeight: (
    id: string,
    body: { source: string; dest: string; weight: number },
  ) =>
    request<Snapshot>(`/sessions/${id}/weight`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  setBias: (id: string, body: { id: string; bias: number }) =>
    request<Snapshot>(`/sessions/${id}/bias`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  setCustomData: (id: string, points: Point[] | null) =>
    request<Snapshot>(`/sessions/${id}/custom-data`, {
      method: "POST",
      body: JSON.stringify(points ? { points } : { clear: true }),
    }),
  predict: (id: string) =>
    request<PredictResponse>(`/sessions/${id}/predict`, { method: "POST", body: "{}" }),
  loadParams: (id: string, params: ParamsPayload) =>
    request<Snapshot>(`/sessions/${id}/params`, {
      method: "POST",
      body: JSON.stringify(params),
    }),
};
