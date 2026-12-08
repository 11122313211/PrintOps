export interface ApiError extends Error {
  code?: string;
  status?: number;
  requestId?: string;
}

export interface FailedRequestContext {
  path: string;
  body: Record<string, unknown>;
  method: string;
  conflict: boolean;
  fieldBefore: Array<{
    fieldPath: string;
    label: string;
    value: unknown;
  }>;
}

export interface StreamStageEvent {
  step?: string;
  tool?: string;
  detail?: string;
  [key: string]: unknown;
}

export interface StreamDeltaEvent {
  text?: string;
  [key: string]: unknown;
}

export interface StorageInfo {
  mode: string;
  persistent: boolean;
  path?: string;
}

export interface ToolStatItem {
  tool: string;
  calls: number;
  total?: number;
  ok: number;
  failed: number;
  blocked: number;
  rejected: number;
  successRate: number;
  avgMs: number;
  p95Ms: number;
  blockedReasons?: Record<string, number>;
}

export interface ToolStatsResponse {
  window?: string;
  windowDays?: number;
  scope?: string;
  totals?: {
    calls: number;
    ok?: number;
    failed?: number;
    blocked?: number;
    rejected?: number;
    successRate: number;
    avgMs: number;
    p95Ms: number;
  };
  tools: ToolStatItem[];
  blockedReasons?: Array<{ reason: string; count: number }>;
  llmSummary?: {
    calls: number;
    fallbackCalls?: number;
    fallbackRate?: number;
    truncatedCalls?: number;
    avgLatencyMs?: number;
    totalTokens?: number;
    avgRequestBytes?: number;
  };
}

export interface ProbeTestResult {
  ok?: boolean;
  chosenProtocol?: string;
  agentCapable?: boolean;
  summary?: string;
  detail?: string;
  capabilities?: {
    agent?: boolean | string;
    json?: boolean | string;
    native?: boolean | string;
    chat?: boolean | string;
  };
  checks?: Record<string, { ok?: boolean; detail?: string; latencyMs?: number }>;
  [key: string]: unknown;
}
