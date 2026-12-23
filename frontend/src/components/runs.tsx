"use client";

import { useState } from "react";
import { LoadError, Loading } from "@/components/states";
import type { Run, RunPage } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const PAGE = 50;
const show = (value: number | string | null, unit = "") => (value === null ? "not reported" : `${value}${unit}`);

export function Runs({ projectId }: { projectId: string }) {
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState("");
  const { data, error, reload } = useApi<RunPage>(`/projects/${projectId}/runs?limit=${PAGE}&offset=${offset}`);

  if (error) return <LoadError message={error} retry={reload} />;
  if (!data) return <Loading what="query runs" />;
  if (data.total === 0)
    return (
      <div className="max-w-2xl px-5 py-4">
        <p>No query runs yet.</p>
        <p className="mt-1 text-muted">
          Create a key under API keys, then send a run from your RAG app with the SDK:
        </p>
        <pre className="mt-3 overflow-x-auto rounded border border-line bg-panel p-3 font-mono text-xs">
          {`import ragsmith

client = ragsmith.Client(api_key)
client.log_run(question, answer, [{"content": text, "source": name, "score": score}])`}
        </pre>
        <button onClick={reload} className="btn mt-3">
          Check again
        </button>
      </div>
    );

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <section aria-label="Query runs" className="max-h-72 overflow-auto border-b border-line lg:max-h-none lg:w-96 lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between border-b border-line px-4 py-2 text-xs text-muted">
          <span>
            {offset + 1}–{offset + data.items.length} of {data.total}
          </span>
          <span className="flex gap-3">
            {offset > 0 && <button onClick={() => setOffset(offset - PAGE)}>Newer</button>}
            {offset + PAGE < data.total && <button onClick={() => setOffset(offset + PAGE)}>Older</button>}
            <button onClick={reload} className="underline">
              Refresh
            </button>
          </span>
        </div>
        <ul>
          {data.items.map((run) => (
            <li key={run.id}>
              <button
                onClick={() => setSelected(run.id)}
                aria-current={selected === run.id}
                className="block w-full border-b border-l-2 border-b-line border-l-transparent px-4 py-2 text-left hover:bg-panel aria-[current=true]:border-l-accent aria-[current=true]:bg-panel"
              >
                <span className="line-clamp-2">{run.query}</span>
                <span className="mt-1 block font-mono text-xs text-muted">
                  {new Date(run.created_at).toLocaleString()} · {run.chunk_count} chunks
                  {run.latency_ms !== null && ` · ${run.latency_ms} ms`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <div className="min-w-0 flex-1 overflow-auto">
        {selected ? (
          <RunDetail projectId={projectId} runId={selected} />
        ) : (
          <p className="px-5 py-4 text-muted">Select a run to inspect its answer and retrieved chunks.</p>
        )}
      </div>
    </div>
  );
}

function RunDetail({ projectId, runId }: { projectId: string; runId: string }) {
  const { data: run, error, reload } = useApi<Run>(`/projects/${projectId}/runs/${runId}`);
  if (error) return <LoadError message={error} retry={reload} />;
  if (!run) return <Loading what="run" />;

  const facts = [
    ["Model", show(run.model)],
    ["Latency", show(run.latency_ms, " ms")],
    ["Input tokens", show(run.input_tokens)],
    ["Output tokens", show(run.output_tokens)],
    ...Object.entries(run.metadata).map(([key, value]) => [key, JSON.stringify(value)]),
  ];

  return (
    <article className="divide-y divide-line">
      <div className="px-5 py-4">
        <h2 className="text-base font-semibold">{run.query}</h2>
        <p className={`mt-2 max-w-3xl whitespace-pre-wrap ${run.answer ? "" : "text-muted"}`}>
          {run.answer ?? "No answer was reported."}
        </p>
      </div>
      <dl className="flex flex-wrap gap-x-8 gap-y-2 px-5 py-3">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="label">{label}</dt>
            <dd className="font-mono text-xs">{value}</dd>
          </div>
        ))}
      </dl>
      <div>
        <h3 className="px-5 pt-3 pb-1 font-semibold">Retrieved chunks ({run.chunks.length})</h3>
        {run.chunks.length === 0 ? (
          <p className="px-5 pb-4 text-muted">No chunks were reported.</p>
        ) : (
          <ol>
            {run.chunks.map((chunk) => (
              <li key={chunk.rank} className="flex gap-4 border-t border-line px-5 py-3">
                <span className="font-mono text-xs text-muted">{chunk.rank}</span>
                <div className="min-w-0 flex-1">
                  <p className="mb-1 flex flex-wrap gap-x-4 font-mono text-xs text-muted">
                    <span>{chunk.source ?? "source not reported"}</span>
                    <span>score {show(chunk.score)}</span>
                  </p>
                  <p className="max-w-3xl wrap-break-word whitespace-pre-wrap">{chunk.content}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </article>
  );
}
