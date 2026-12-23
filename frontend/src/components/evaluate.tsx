"use client";

import { useState } from "react";
import { Sources } from "@/components/run-view";
import { LoadError, Loading } from "@/components/states";
import { api, post, type Dataset, type Eval, type EvalSummary, type Index } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const percent = (value: number | null) => (value === null ? "n/a" : `${Math.round(value * 100)}%`);

export function Evaluate({ projectId }: { projectId: string }) {
  const base = `/projects/${projectId}`;
  const datasets = useApi<Dataset[]>(`${base}/datasets`);
  const indexes = useApi<Index[]>(`${base}/indexes`);
  const evals = useApi<EvalSummary[]>(`${base}/evaluations`);
  const [datasetId, setDatasetId] = useState("");
  const [indexId, setIndexId] = useState("");
  const [topK, setTopK] = useState(3);
  const [method, setMethod] = useState("similarity");
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");

  const error = datasets.error ?? indexes.error ?? evals.error;
  if (error)
    return <LoadError message={error} retry={() => (datasets.reload(), indexes.reload(), evals.reload())} />;
  if (!datasets.data || !indexes.data || !evals.data) return <Loading what="evaluation" />;

  const dataset = datasets.data.find((d) => d.id === datasetId) ?? datasets.data[0];
  const ready = indexes.data.filter((i) => i.status === "ready");
  const index = ready.find((i) => i.id === indexId) ?? ready[0];
  const current = evals.data.find((e) => e.id === selected) ?? evals.data[0];

  async function act(label: string, action: () => Promise<void>) {
    setBusy(label);
    setProblem("");
    try {
      await action();
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto md:flex-row md:overflow-hidden">
      <aside className="space-y-8 border-b border-line bg-panel p-6 md:w-80 md:shrink-0 md:overflow-auto md:border-r md:border-b-0">
        <section className="space-y-2">
          <h2 className="font-semibold">Test questions</h2>
          {dataset && (
            <>
              <select value={dataset.id} onChange={(e) => setDatasetId(e.target.value)} aria-label="Question set" className="field">
                {datasets.data.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.cases.length})
                  </option>
                ))}
              </select>
              <button
                onClick={() =>
                  window.confirm(`Delete the question set ${dataset.name}?`) &&
                  act("Deleting…", async () => {
                    await api(`${base}/datasets/${dataset.id}`, { method: "DELETE" });
                    datasets.reload();
                  })
                }
                className="link"
              >
                Delete this set
              </button>
            </>
          )}
          <label className="btn-quiet block cursor-pointer text-center focus-within:border-accent">
            Import questions
            <input
              type="file"
              accept=".json,.csv"
              disabled={!!busy}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                act("Importing…", async () => {
                  const body = new FormData();
                  body.append("file", file);
                  const added = await api<Dataset>(`${base}/datasets`, { method: "POST", body });
                  setDatasetId(added.id);
                  datasets.reload();
                });
              }}
            />
          </label>
          <p className="text-xs text-muted">
            JSON or CSV with question, expected_sources (file names; separate with ; in CSV) and optional expected_answer.
          </p>
        </section>

        {dataset && (
          <section className="space-y-3">
            <h2 className="font-semibold">Run</h2>
            {!index ? (
              <p className="text-muted">Build an index in the Workbench, or evaluate your own app with the SDK.</p>
            ) : (
              <>
                <select value={index.id} onChange={(e) => setIndexId(e.target.value)} aria-label="Index to test" className="field">
                  {ready.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
                <label className="flex items-center justify-between gap-2">
                  Chunks to retrieve
                  <input type="number" min={1} max={10} value={topK} onChange={(e) => setTopK(Number(e.target.value))} className="field w-20" />
                </label>
                <select value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Retrieval method" className="field">
                  <option value="similarity">Most similar</option>
                  <option value="mmr">Similar but varied</option>
                </select>
                <button
                  disabled={!!busy}
                  onClick={() =>
                    act("Running…", async () => {
                      const run = await post<Eval>(`${base}/evaluations`, {
                        dataset_id: dataset.id,
                        index_id: index.id,
                        top_k: topK,
                        method,
                      });
                      setSelected(run.id);
                      evals.reload();
                    })
                  }
                  className="btn w-full"
                >
                  {busy === "Running…" ? busy : "Run benchmark"}
                </button>
              </>
            )}
          </section>
        )}
        <p aria-live="polite" className="text-bad">
          {problem}
        </p>
      </aside>

      <div className="min-w-0 flex-1 p-6 md:overflow-auto">
        {current ? (
          <Report key={current.id} base={base} current={current} all={evals.data} select={setSelected} />
        ) : (
          <p className="text-muted">Import questions and run a benchmark to see which ones fail.</p>
        )}
      </div>
    </div>
  );
}

function Report({
  base,
  current,
  all,
  select,
}: {
  base: string;
  current: EvalSummary;
  all: EvalSummary[];
  select: (id: string) => void;
}) {
  const [otherId, setOtherId] = useState("");
  const run = useApi<Eval>(`${base}/evaluations/${current.id}`);
  const other = all.find((e) => e.id === otherId);
  const s = current.summary;
  const metrics = [
    ["Failed", (x: EvalSummary["summary"]) => `${x.failed} of ${x.questions}`, "Questions with a missed source or an error"],
    ["Hit rate", (x: EvalSummary["summary"]) => percent(x.hit_rate), "Questions where an expected source was retrieved"],
    ["Source recall", (x: EvalSummary["summary"]) => percent(x.recall), "Share of expected sources retrieved"],
    ["Source precision", (x: EvalSummary["summary"]) => percent(x.precision), "Share of retrieved chunks from expected sources"],
    ["Latency", (x: EvalSummary["summary"]) => (x.latency_ms === null ? "n/a" : `${Math.round(x.latency_ms)} ms`), "Average per question"],
  ] as const;
  const name = (e: EvalSummary) => `${e.dataset_name}: ${e.label} (${new Date(e.created_at).toLocaleTimeString()})`;

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap gap-3">
        <select value={current.id} onChange={(e) => select(e.target.value)} aria-label="Result shown" className="field w-auto max-w-full">
          {all.map((e) => (
            <option key={e.id} value={e.id}>
              {name(e)}
            </option>
          ))}
        </select>
        {all.length > 1 && (
          <select value={otherId} onChange={(e) => setOtherId(e.target.value)} aria-label="Compare with" className="field w-auto max-w-full">
            <option value="">Compare with…</option>
            {all
              .filter((e) => e.id !== current.id)
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {name(e)}
                </option>
              ))}
          </select>
        )}
      </div>

      <table className="w-full text-left tabular-nums">
        {other && (
          <thead className="text-xs text-muted">
            <tr>
              <th className="font-medium">Metric</th>
              <th className="font-medium">Shown</th>
              <th className="font-medium">Compared</th>
            </tr>
          </thead>
        )}
        <tbody>
          {metrics.map(([label, format, help]) => (
            <tr key={label} className="border-b border-line">
              <th className="py-2 font-normal" title={help}>
                {label}
              </th>
              <td className="py-2 text-lg font-semibold">{format(s)}</td>
              {other && <td className="py-2 text-lg text-muted">{format(other.summary)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-muted">
        Calculated from source file names, with no LLM.
        {s.scored < s.questions && ` ${s.questions - s.scored} questions had no expected source or errored, so are not scored.`}
      </p>
      {other && other.dataset_name !== current.dataset_name && (
        <p className="text-bad">These runs used different question sets, so the numbers are not comparable.</p>
      )}

      {run.error ? (
        <LoadError message={run.error} retry={run.reload} />
      ) : !run.data ? (
        <Loading what="questions" />
      ) : (
        <div>
          <h2 className="mb-2 font-semibold">Questions, failures first</h2>
          {[...run.data.results]
            .sort((a, b) => b.reasons.length - a.reasons.length)
            .map((r) => (
              <details key={r.case_id} className="border-t border-line py-2">
                <summary className="cursor-pointer">
                  <span className={`mr-2 font-semibold ${r.reasons.length ? "text-bad" : "text-muted"}`}>
                    {r.reasons.length ? "Failed" : r.hit === null ? "Not scored" : "Passed"}
                  </span>
                  {r.question}
                </summary>
                <div className="space-y-3 py-3">
                  {r.reasons.map((reason) => (
                    <p key={reason} className="text-bad">
                      {reason}
                    </p>
                  ))}
                  {r.expected_sources.length > 0 && <p className="text-muted">Expected: {r.expected_sources.join(", ")}</p>}
                  {r.answer && <p className="whitespace-pre-wrap">{r.answer}</p>}
                  <Sources chunks={r.chunks} />
                </div>
              </details>
            ))}
        </div>
      )}
    </div>
  );
}
