"use client";

import { useState } from "react";
import { RunView } from "@/components/run-view";
import { LoadError, Loading } from "@/components/states";
import { post, type Index, type Run, type RunPage } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const PAGE = 50;

export function Ask({ projectId, go }: { projectId: string; go: () => void }) {
  const base = `/projects/${projectId}`;
  const indexes = useApi<Index[]>(`${base}/indexes`);
  const [offset, setOffset] = useState(0);
  const [chosen, setChosen] = useState("");
  const [selected, setSelected] = useState("");
  const history = useApi<RunPage>(`${base}/runs?limit=${PAGE}&offset=${offset}`);

  const error = indexes.error ?? history.error;
  if (error) return <LoadError message={error} retry={() => (indexes.reload(), history.reload())} />;
  if (!indexes.data) return <Loading what="questions" />;
  const ready = indexes.data.filter((i) => i.status === "ready");
  const index = ready.find((i) => i.id === chosen) ?? ready[0];
  const data = history.data;

  if (!index && data?.total === 0)
    return (
      <div className="flex min-h-0 flex-1 flex-col justify-between overflow-auto">
        <div className="p-6 md:p-12">
          <p className="max-w-xl text-4xl font-bold tracking-tighter text-balance md:text-5xl">Nothing to answer from yet.</p>
          <p className="mt-3 text-base text-muted">Add documents and build an index, then ask here.</p>
          <button onClick={go} className="btn mt-6 px-6 py-3 text-base">
            Add documents
          </button>
        </div>
        <div className="flex gap-2 border-t border-line p-4 md:px-12 md:py-5">
          <input disabled aria-label="Question" placeholder="Build an index to ask a question" className="field bg-panel py-3 text-base" />
          <button disabled className="btn shrink-0 px-6">
            Ask
          </button>
        </div>
      </div>
    );

  return (
    <div className="flex min-h-0 flex-1 flex-col-reverse overflow-auto md:flex-row md:overflow-hidden">
      <aside className={`border-t border-line bg-panel md:w-72 md:shrink-0 md:overflow-auto md:border-t-0 md:border-r ${data?.total === 0 ? "hidden" : ""}`}>
        <h2 className="px-5 pt-5 pb-2 font-semibold">Past questions</h2>
        <ul>
          {data?.items.map((run) => (
            <li key={run.id}>
              <button
                onClick={() => setSelected(run.id)}
                aria-current={selected === run.id}
                className="row"
              >
                <span className="line-clamp-2">{run.query}</span>
                <span className="mt-1 block text-xs text-muted">{new Date(run.created_at).toLocaleString()}</span>
              </button>
            </li>
          ))}
        </ul>
        {data && data.total > PAGE && (
          <p className="flex gap-4 px-5 py-3">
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
      <div className="min-w-0 flex-1 p-6 md:overflow-auto md:p-10">
        <div className="mx-auto max-w-3xl space-y-8">
          {index && !selected && <p className="enter pt-4 text-4xl font-bold tracking-tighter md:text-5xl">What do you want to know?</p>}
          {!index ? (
            <p className="text-muted">Build an index first.</p>
          ) : (
            <>
              {ready.length > 1 && (
                <label className="flex items-center gap-2 text-muted">
                  Index
                  <select value={index.id} onChange={(e) => setChosen(e.target.value)} className="field w-auto">
                    {ready.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <AskForm
                key={index.id}
                path={`${base}/indexes/${index.id}/ask`}
                asked={(run) => {
                  setSelected(run.id);
                  setOffset(0);
                  history.reload();
                }}
              />
            </>
          )}
          {selected && <Selected key={selected} path={`${base}/runs/${selected}`} />}
        </div>
      </div>
    </div>
  );
}

function Selected({ path }: { path: string }) {
  const { data, error, reload } = useApi<Run>(path);
  if (error) return <LoadError message={error} retry={reload} />;
  return data ? (
    <div className="enter">
      <RunView run={data} />
    </div>
  ) : (
    <Loading what="answer" />
  );
}

function AskForm({ path, asked }: { path: string; asked: (run: Run) => void }) {
  const [topK, setTopK] = useState(3);
  const [method, setMethod] = useState("similarity");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = String(new FormData(event.currentTarget).get("question"));
    setBusy(true);
    setProblem("");
    try {
      asked(await post<Run>(path, { question, top_k: topK, method }));
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
        <div className="flex gap-2">
          <input name="question" required maxLength={2000} aria-label="Question" placeholder="Ask your documents a question" className="field text-base" />
          <button disabled={busy} className="btn shrink-0">
            {busy ? "Answering…" : "Ask"}
          </button>
        </div>
        <details>
          <summary className="link cursor-pointer">Retrieval settings</summary>
          <div className="mt-2 flex flex-wrap gap-4">
            <label className="flex items-center gap-2">
              Chunks to retrieve
              <input type="number" min={1} max={10} value={topK} onChange={(e) => setTopK(Number(e.target.value))} className="field w-20" />
            </label>
            <label className="flex items-center gap-2">
              Method
              <select value={method} onChange={(e) => setMethod(e.target.value)} className="field w-auto">
                <option value="similarity">Most similar</option>
                <option value="mmr">Similar but varied</option>
                <option value="hybrid">Meaning and keywords</option>
              </select>
            </label>
          </div>
        </details>
        <p aria-live="polite" className="text-bad">
          {problem}
        </p>
      </form>
  );
}
