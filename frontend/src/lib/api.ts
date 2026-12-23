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
