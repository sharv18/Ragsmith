"use client";

import { useState } from "react";
import { RunView } from "@/components/run-view";
import { LoadError, Loading } from "@/components/states";
import type { Run, RunPage } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const PAGE = 50;

export function Runs({ projectId }: { projectId: string }) {
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState("");
  const { data, error, reload } = useApi<RunPage>(`/projects/${projectId}/runs?limit=${PAGE}&offset=${offset}`);

  if (error) return <LoadError message={error} retry={reload} />;
  if (!data) return <Loading what="history" />;
  if (data.total === 0)
    return <p className="p-6 text-muted">Nothing yet. Questions you ask, or your app sends, appear here.</p>;

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <aside className="max-h-64 overflow-auto border-b border-line md:max-h-none md:w-80 md:border-r md:border-b-0">
        <ul>
          {data.items.map((run) => (
            <li key={run.id}>
              <button
                onClick={() => setSelected(run.id)}
                aria-current={selected === run.id}
                className="block w-full border-b border-line px-6 py-3 text-left hover:bg-panel aria-[current=true]:bg-tint"
              >
                <span className="line-clamp-2">{run.query}</span>
                <span className="mt-1 block text-xs text-muted">{new Date(run.created_at).toLocaleString()}</span>
              </button>
            </li>
          ))}
        </ul>
        {data.total > PAGE && (
          <p className="flex gap-4 px-6 py-3">
            {offset > 0 && (
              <button onClick={() => setOffset(offset - PAGE)} className="link">
                Newer
              </button>
            )}
            {offset + PAGE < data.total && (
              <button onClick={() => setOffset(offset + PAGE)} className="link">
                Older
              </button>
            )}
          </p>
        )}
      </aside>
      <div className="min-w-0 flex-1 overflow-auto p-6">
        {selected ? (
          <Selected key={selected} path={`/projects/${projectId}/runs/${selected}`} />
        ) : (
          <p className="text-muted">Choose a question to see its answer and sources.</p>
        )}
      </div>
    </div>
  );
}

function Selected({ path }: { path: string }) {
  const { data, error, reload } = useApi<Run>(path);
  if (error) return <LoadError message={error} retry={reload} />;
  return data ? <RunView run={data} /> : <Loading what="answer" />;
}
