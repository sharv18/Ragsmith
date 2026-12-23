export type Project = { id: string; name: string; description: string; created_at: string };

type ErrorBody = {
  error?: { message: string; request_id: string; details?: { field: string; message: string }[] };
};

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  }).catch(() => null);
  const body = await response?.json().catch(() => null);
  if (response?.ok && body !== null) return body as T;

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
