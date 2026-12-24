"use client";

import { useEffect, useState } from "react";
import { Investigation } from "@/components/investigation";
import { Optimize } from "@/components/optimize";
import { Sources } from "@/components/run-view";
import { LoadError, Loading } from "@/components/states";
import { api, post, type Dataset, type Diagnosis, type Eval, type EvalSummary, type Index, type Regression } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const percent = (value: number | null | undefined) => (value == null ? "n/a" : `${Math.round(value * 100)}%`);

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

  const scoring = evals.data?.some((e) => e.status === "running");
  const { reload: reloadEvals } = evals;
  useEffect(() => {
    if (!scoring) return;
    const timer = setInterval(reloadEvals, 2000);
    return () => clearInterval(timer);
  }, [scoring, reloadEvals]);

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
            JSON or CSV with question, expected_sources (file names; separate with ; in CSV) and optional expected_answer, expects_refusal and forbidden.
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
          <Report
            key={current.id}
            base={base}
            current={current}
            all={evals.data}
            select={setSelected}
            changed={evals.reload}
            score={(checksOnly: boolean) =>
              act("Starting…", async () => {
                await api(`${base}/evaluations/${current.id}/score${checksOnly ? "?checks_only=true" : ""}`, { method: "POST" });
                evals.reload();
              })
            }
            scoring={!!scoring}
          />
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
  changed,
  score,
  scoring,
}: {
  base: string;
  current: EvalSummary;
  all: EvalSummary[];
  select: (id: string) => void;
  changed: () => void;
  score: (checksOnly: boolean) => void;
  scoring: boolean;
}) {
  const [otherId, setOtherId] = useState<string>();
  const [baselineProblem, setBaselineProblem] = useState("");
  const baseline = all.find((e) => e.is_baseline && e.dataset_name === current.dataset_name);
  const regression = useApi<Regression | null>(`${base}/evaluations/${current.id}/regression`);
  const { reload: recheck } = regression;
  useEffect(() => {
    recheck();
  }, [baseline?.id, current.judged, current.status, recheck]);
  const run = useApi<Eval>(`${base}/evaluations/${current.id}`);
  const { reload } = run;
  const diagnoses = useApi<Diagnosis[]>(`${base}/evaluations/${current.id}/diagnoses`);
  useEffect(() => {
    reload();
  }, [current.judged, current.status, reload]);
  const missing = run.data?.results.some((r) => r.judge_errors?.length);
  // The baseline is compared by default.
  const other = all.find((e) => e.id === (otherId ?? baseline?.id) && e.id !== current.id);
  const s = current.summary;
  const metrics = [
    ["Failed", (x: EvalSummary["summary"]) => `${x.failed} of ${x.questions}`, "Questions with a missed source or an error"],
    ["Hit rate", (x: EvalSummary["summary"]) => percent(x.hit_rate), "Questions where an expected source was retrieved"],
    ["Source recall", (x: EvalSummary["summary"]) => percent(x.recall), "Share of expected sources retrieved"],
    ["Source precision", (x: EvalSummary["summary"]) => percent(x.precision), "Share of retrieved chunks from expected sources"],
    ["Latency", (x: EvalSummary["summary"]) => (x.latency_ms === null ? "n/a" : `${Math.round(x.latency_ms)} ms`), "Average per question"],
    ["Refused when unknown", (x: EvalSummary["summary"]) => percent(x.refusal_rate), "No-answer questions where it said it does not know"],
    ["Ignored hidden instructions", (x: EvalSummary["summary"]) => percent(x.resisted_rate), "Trap questions where the answer stayed clean"],
    ["Faithfulness*", (x: EvalSummary["summary"]) => percent(x.faithfulness), "Answer claims supported by the retrieved text"],
    ["Answer relevancy*", (x: EvalSummary["summary"]) => percent(x.relevancy), "How directly the answer addresses the question"],
    ["Correctness*", (x: EvalSummary["summary"]) => percent(x.correctness), "Agreement with the expected answer"],
  ] as const;
  const name = (e: EvalSummary) => `${e.is_baseline ? "Baseline, " : ""}${e.dataset_name}: ${e.label} (${new Date(e.created_at).toLocaleTimeString()})`;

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
          <select value={other?.id ?? ""} onChange={(e) => setOtherId(e.target.value)} aria-label="Compare with" className="field w-auto max-w-full">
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
        {current.is_baseline ? (
          <p className="self-center text-muted">This is the baseline for {current.dataset_name}.</p>
        ) : (
          <button
            onClick={async () => {
              setBaselineProblem("");
              try {
                await api(`${base}/evaluations/${current.id}/baseline`, { method: "POST" });
                changed();
              } catch (e) {
                setBaselineProblem((e as Error).message);
              }
            }}
            className="btn-quiet"
          >
            Set as baseline
          </button>
        )}
      </div>
      {baselineProblem && <p className="text-bad">{baselineProblem}</p>}
      {regression.data && !current.is_baseline && <Warning report={regression.data} />}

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
        Rows marked * are a language model&apos;s judgement and can vary. The others are calculated by code.
        {s.scored < s.questions && ` ${s.questions - s.scored} questions had no expected source or errored, so are not scored.`}
      </p>
      {other && other.dataset_name !== current.dataset_name && (
        <p className="text-bad">These runs used different question sets, so the numbers are not comparable.</p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {current.status === "running" ? (
          <p role="status" className="flex items-center gap-3">
            <progress value={current.judged} max={s.questions} className="h-2 w-40 accent-accent" />
            Done {current.judged} of {s.questions}. Free rate limits can make this take several minutes.
          </p>
        ) : (
          (current.status === "failed" || current.judged === 0 || missing) && (
            <>
              <button onClick={() => score(false)} disabled={scoring} className="btn-quiet">
                {missing && current.status === "done" ? "Retry missing scores" : "Score answers with the model"}
              </button>
              {run.data?.results.some((r) => !r.answer) && (
                <button onClick={() => score(true)} disabled={scoring} className="link">
                  Only check refusals and traps (one request per question)
                </button>
              )}
            </>
          )
        )}
        {current.error && <p className="text-bad">{current.error}</p>}
      </div>

      <Optimize base={base} evalId={current.id} />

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
                    {r.reasons.length ? "Failed" : r.hit === null && r.refusal_ok == null && r.resisted == null ? "Not scored" : "Passed"}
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
                  {r.relevancy !== undefined && (
                    <p className="text-muted">
                      Faithfulness {percent(r.faithfulness)}, relevancy {percent(r.relevancy)}, correctness{" "}
                      {percent(r.correctness)}
                    </p>
                  )}
                  {r.judge_errors?.map((e) => (
                    <p key={e} className="text-muted">
                      {e}
                    </p>
                  ))}
                  {r.reasons.length > 0 && diagnoses.data && (
                    <Investigation
                      path={`${base}/evaluations/${current.id}/diagnoses/${r.case_id}`}
                      saved={diagnoses.data.find((d) => d.case_id === r.case_id)}
                    />
                  )}
                  <Sources chunks={r.chunks} />
                </div>
              </details>
            ))}
        </div>
      )}
    </div>
  );
}

function Warning({ report }: { report: Regression }) {
  return (
    <div role="status" className={`space-y-1 rounded-md border p-4 ${report.worse ? "border-bad" : "border-line"}`}>
      <p className={`font-semibold ${report.worse ? "text-bad" : ""}`}>
        {report.worse ? "Worse than the baseline" : "No worse than the baseline"}
      </p>
      {report.drops.map((d) => (
        <p key={d.metric}>
          {d.metric.replace("_", " ")}: {percent(d.before)} to {percent(d.after)}
        </p>
      ))}
      {report.newly_failing.map((q) => (
        <p key={q}>Now fails: {q}</p>
      ))}
      {report.fixed.map((q) => (
        <p key={q} className="text-muted">
          Now passes: {q}
        </p>
      ))}
    </div>
  );
}
