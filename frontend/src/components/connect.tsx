"use client";

import { useState } from "react";
import { Art } from "@/components/art";
import { LoadError, Loading } from "@/components/states";
import { api, type ApiKey } from "@/lib/api";
import { useApi } from "@/lib/use-api";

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
    <div className="min-h-0 flex-1 overflow-auto bg-panel p-6 md:p-10">
    <div className="enter mx-auto max-w-3xl space-y-4 rounded-xl border border-line bg-canvas p-6 md:p-8">
      <div className="flex flex-wrap items-center gap-5">
        <Art name="connect" className="h-16" />
        <div className="min-w-48 flex-1">
          <h2 className="text-2xl font-semibold tracking-tight">Connect your app</h2>
          <p className="text-muted">Already have a RAG app? Create a key, then send each answer to Ragsmith with the Python SDK.</p>
        </div>
      </div>
      <pre className="overflow-x-auto rounded-md bg-panel p-4 font-mono text-xs">
        {`import ragsmith

client = ragsmith.Client(api_key)
client.log_run(question, answer, [{"content": text, "source": name, "score": score}])`}
      </pre>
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
