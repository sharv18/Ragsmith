export type Project = { id: string; name: string; description: string; created_at: string };

type ErrorBody = {
  error?: { message: string; request_id: string; details?: { field: string; message: string }[] };
};

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    ...init,
    headers: {
      // A custom header forces a CORS preflight, so other sites cannot call the local API.
      "X-Requested-With": "ragsmith",
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    },
  }).catch(() => null);
  const body = await response?.json().catch(() => undefined);
  if (response?.ok && body !== undefined) {
    // Lets the progress bar catch up after something was added or removed.
    if (init?.method && typeof window !== "undefined") window.dispatchEvent(new Event("ragsmith:changed"));
    return body as T;
  }

  const error = (body as ErrorBody | null)?.error;
  if (!error) throw new Error("Cannot reach the RAGSMITH API. Is the backend running?");
  const details = error.details?.map((d) => `${d.field}: ${d.message}`).join("; ");
  throw new Error(`${details || error.message} (request ${error.request_id})`);
}

export type RunSummary = {
  id: string;
  query: string;
  latency_ms: number | null;
  chunk_count: number;
  created_at: string;
};
export type RunPage = { items: RunSummary[]; total: number };
export type Run = {
  id: string;
  query: string;
  answer: string | null;
  model: string | null;
  latency_ms: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  metadata: Record<string, unknown>;
  created_at: string;
  chunks: {
    rank: number;
    content: string;
    source: string | null;
    score: number | null;
    metadata: Record<string, unknown>;
  }[];
};
export type ApiKey = {
  id: string;
  name: string;
  prefix: string;
  created_at: string;
  revoked_at: string | null;
};

export type Doc = { id: string; filename: string; char_count: number; created_at: string };
export type Span = { content: string; start: number; end: number; tokens: number };
export type Preview = { text_length: number; chunks: Span[] };
export type Index = {
  id: string;
  name: string;
  chunk_size: number;
  chunk_overlap: number;
  headings: boolean;
  status: "building" | "ready" | "failed";
  error: string | null;
  chunk_count: number;
  embedded_count: number;
  token_count: number;
  build_ms: number | null;
};

export const post = <T,>(path: string, body: unknown) =>
  api<T>(path, { method: "POST", body: JSON.stringify(body) });

export type Dataset = {
  id: string;
  name: string;
  cases: { id: string; question: string; expected_sources: string[] }[];
};
export type EvalSummary = {
  id: string;
  dataset_name: string;
  label: string;
  created_at: string;
  status: "running" | "done" | "failed";
  judged: number;
  is_baseline: boolean;
  source: "index" | "sdk";
  error: string | null;
  summary: {
    questions: number;
    scored: number;
    failed: number;
    hit_rate: number | null;
    recall: number | null;
    precision: number | null;
    latency_ms: number | null;
    refusal_rate?: number | null;
    resisted_rate?: number | null;
    faithfulness?: number | null;
    relevancy?: number | null;
    correctness?: number | null;
  };
};
export type EvalResult = {
  case_id: string;
  question: string;
  expected_sources: string[];
  refusal_ok?: boolean | null;
  resisted?: boolean | null;
  answer: string | null;
  chunks: { source: string | null; content: string; score: number | null }[];
  reasons: string[];
  hit: boolean | null;
  faithfulness?: number | null;
  relevancy?: number | null;
  correctness?: number | null;
  judge_errors?: string[];
};
export type Eval = EvalSummary & { results: EvalResult[] };

export type Diagnosis = {
  case_id: string;
  failure_type: "retrieval" | "generation" | "both";
  evidence: { id: string; kind: string; text: string }[];
  hypotheses: { cause: string; explanation: string; evidence: string[]; experiment: string }[];
  rejected: number;
  steps: string[];
  tokens: number;
  index_available: boolean;
  model: string;
};

export type Settings = { chunk_size: number; chunk_overlap: number; top_k: number; method: string; headings?: boolean };
export type Experiment = {
  change: string;
  config: Settings;
  improved: boolean;
  error: string | null;
  summary: (EvalSummary["summary"] & { context_tokens: number }) | null;
};
export type Optimization = {
  budget: number;
  experiments: Experiment[];
  best: number;
  status: "running" | "done" | "failed";
  stop_reason: string | null;
};

export type Analysis = {
  config: { dataset_id: string; index_id: string; top_k: number; method: string };
  total: number;
  stages: { name: string; findings: { level: "problem" | "warning" | "ok"; text: string }[] }[];
  behaviour: { label: string; value: string; note: string }[];
  why: { question: string; lines: string[] }[];
  fixes: { method: string; top_k: number; title: string; fixed: string[]; broke: string[]; passed: number; tokens: number; note: string | null }[];
  sweep: { method: string; label: string; passed: number[]; tokens: number[] }[];
  documents: { name: string; chunks: number; tokens: number; expected: number; missed: number; noise: number }[];
};

export type Regression = {
  baseline_label: string;
  worse: boolean;
  drops: { metric: string; before: number; after: number }[];
  newly_failing: string[];
  fixed: string[];
};
