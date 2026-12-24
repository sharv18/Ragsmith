"use client";

import { useState } from "react";
import { LoadError, Loading } from "@/components/states";
import { api, type ApiKey } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const SNIPPET = `import ragsmith

client = ragsmith.Client(api_key)

# Record one answer
client.log_run(question, answer,
    [{"content": text, "source": name, "score": score}])

# Run a whole question set
def rag(question):
    return {"answer": ..., "chunks": [...]}

client.evaluate("name of your question set", rag)`;

export function Connect({ projectId }: { projectId: string }) {
  const path = `/projects/${projectId}/keys`;
  const { data: keys, error, reload } = useApi<ApiKey[]>(path);
  const [created, setCreated] = useState("");
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  async function act(action: () => Promise<void>) {
    setBusy(true);
    setProblem("");
    try {
      await action();
      reload();
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    act(async () => {
      const body = JSON.stringify(Object.fromEntries(new FormData(form)));
      const { key } = await api<{ key: string }>(path, { method: "POST", body });
      setCreated(key);
      setCopied(false);
      form.reset();
    });
  }

  function revoke(key: ApiKey) {
    if (!window.confirm(`Revoke "${key.name}"? Apps using it will stop recording runs.`)) return;
    act(async () => {
      await api(`${path}/${key.id}`, { method: "DELETE" });
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto xl:flex-row xl:overflow-hidden">
      <div className="order-2 bg-ink p-6 text-white md:p-8 xl:w-1/2 xl:overflow-auto">
        <h2 className="mb-4 font-bold">Python SDK</h2>
        <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-white/85">
          {SNIPPET.split("\n").map((line, i) => (
            <span key={i} className="enter block min-h-4" style={{ animationDelay: `${i * 60}ms` }}>
              {line}
            </span>
          ))}
        </pre>
      </div>
      <div className="order-1 space-y-4 p-6 md:p-8 xl:w-1/2 xl:overflow-auto">
        <h2 className="text-xl font-bold">API keys</h2>
        <p className="text-muted">Your app uses a key to send its answers here. A key is shown only once.</p>
      <form onSubmit={create} className="flex items-end gap-2">
        <label className="flex-1">
          <span className="mb-1 block text-muted">Key name</span>
          <input name="name" required maxLength={80} className="field" />
        </label>
        <button disabled={busy} className="btn">
          {busy ? "Working…" : "Create key"}
        </button>
      </form>
      <p aria-live="polite" className="text-bad">
        {problem}
      </p>
      {created && (
        <div className="rounded border border-accent bg-tint p-3">
          <p>Copy this key now. It will not be shown again.</p>
          <code className="mt-2 block font-mono text-xs break-all select-all">{created}</code>
          <div className="mt-2 flex gap-4">
            <button
              onClick={() => navigator.clipboard.writeText(created).then(() => setCopied(true))}
              className="underline"
            >
              {copied ? "Copied" : "Copy"}
            </button>
            <button onClick={() => setCreated("")} className="underline">
              Hide
            </button>
          </div>
        </div>
      )}
      {error ? (
        <LoadError message={error} retry={reload} />
      ) : !keys ? (
        <Loading what="keys" />
      ) : keys.length === 0 ? (
        <p className="text-muted">No keys yet.</p>
      ) : (
        <table className="w-full text-left">
          <thead className="border-b border-line text-xs text-muted">
            <tr>
              <th className="py-2 font-medium">Name</th>
              <th className="py-2 font-medium">Key</th>
              <th className="py-2 font-medium">Created</th>
              <th className="py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((key) => (
              <tr key={key.id} className="border-b border-line">
                <td className="py-2">{key.name}</td>
                <td className="py-2 font-mono text-xs">{key.prefix}…</td>
                <td className="py-2 font-mono text-xs">{new Date(key.created_at).toLocaleDateString()}</td>
                <td className="py-2">
                  {key.revoked_at ? (
                    <span className="text-muted">Revoked</span>
                  ) : (
                    <button onClick={() => revoke(key)} disabled={busy} className="text-bad underline">
                      Revoke
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      </div>
    </div>
  );
}
