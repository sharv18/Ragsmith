import { useEffect, useState } from "react";
import { LoadError, Loading } from "@/components/states";
import { post, type Experiment, type Optimization } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const percent = (value: number | null | undefined) => (value == null ? "n/a" : `${Math.round(value * 100)}%`);

const describe = ({ config: c }: Experiment) =>
  `${c.chunk_size} tokens, ${c.chunk_overlap} overlap, top ${c.top_k} ${c.method === "mmr" ? "varied" : c.method === "hybrid" ? "hybrid" : "similar"}${c.headings ? ", with headings" : ""}`;

export function Optimize({ base, evalId }: { base: string; evalId: string }) {
  const path = `${base}/evaluations/${evalId}/optimization`;
  const state = useApi<Optimization | null>(path);
  const [budget, setBudget] = useState(12);
  const [problem, setProblem] = useState("");
  const [built, setBuilt] = useState("");
  const running = state.data?.status === "running";
  const { reload } = state;

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(reload, 1500);
    return () => clearInterval(timer);
  }, [running, reload]);

  if (state.error) return <LoadError message={state.error} retry={reload} />;
  if (state.data === undefined) return <Loading what="experiments" />;

  const result = state.data;
  const best = result?.status === "done" ? result.experiments[result.best] : undefined;
  const first = result?.experiments[0];
  const rechunked =
    best &&
    first &&
    (best.config.chunk_size !== first.config.chunk_size ||
      best.config.chunk_overlap !== first.config.chunk_overlap ||
      !!best.config.headings !== !!first.config.headings);

  async function act(action: () => Promise<unknown>) {
    setProblem("");
    try {
      await action();
    } catch (error) {
      setProblem((error as Error).message);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border border-line bg-canvas p-6">
      <h2 className="text-lg font-semibold">Find better retrieval settings</h2>
      <p className="text-muted">
        Changes one setting at a time and tests it on the same questions. Uses no model calls and leaves your indexes as they are.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2">
          Experiments
          <input type="number" min={1} max={20} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="field w-20" />
        </label>
        <button
          disabled={running}
          onClick={() =>
            act(async () => {
              setBuilt("");
              await post(path, { budget });
              reload();
            })
          }
          className="btn"
        >
          {running ? "Running…" : result ? "Run again" : "Start"}
        </button>
        {result && running && (
          <span role="status" className="text-muted">
            {Math.max(0, result.experiments.length - 1)} of {result.budget} done
          </span>
        )}
      </div>
      <p aria-live="polite" className="text-bad">
        {problem}
      </p>

      {result && result.experiments.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left tabular-nums">
            <thead className="text-xs text-muted">
              <tr>
                <th className="font-medium">Change tried</th>
                <th className="px-2 font-medium">Recall</th>
                <th className="px-2 font-medium">Precision</th>
                <th className="px-2 font-medium">Context tokens</th>
              </tr>
            </thead>
            <tbody>
              {result.experiments.map((e, i) => (
                <tr key={i} className={`border-t border-line ${best && i === result.best ? "font-semibold" : ""}`}>
                  <td className="py-2" title={describe(e)}>
                    {e.change}
                    {e.improved && <span className="text-muted"> (improved)</span>}
                    {e.error && <span className="text-bad"> {e.error}</span>}
                  </td>
                  <td className="px-2">{percent(e.summary?.recall)}</td>
                  <td className="px-2">{percent(e.summary?.precision)}</td>
                  <td className="px-2">{e.summary?.context_tokens ?? "n/a"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {result?.status === "failed" && <p className="text-bad">{result.stop_reason}</p>}
      {best && (
        <div className="space-y-2">
          <p>
            <span className="font-semibold">Best found: </span>
            {describe(best)}
            {result?.best === 0 && " (your current settings)"}. Stopped: {result?.stop_reason}.
          </p>
          <p className="text-xs text-muted">
            Picked on these questions only. Check it on questions it has not seen before relying on it.
          </p>
          {rechunked && (
            <button
              disabled={!!built}
              onClick={() =>
                act(async () => {
                  const { chunk_size, chunk_overlap, headings = false } = best.config;
                  const name = `${chunk_size} tokens, ${chunk_overlap} overlap${headings ? ", headings" : ""}`;
                  await post(`${base}/indexes`, { name, chunk_size, chunk_overlap, headings });
                  setBuilt(name);
                })
              }
              className="btn-quiet"
            >
              {built ? `Building "${built}"` : "Build an index with these settings"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
