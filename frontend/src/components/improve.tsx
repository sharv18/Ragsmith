"use client";

import { Empty } from "@/components/empty";
import { Optimize } from "@/components/optimize";
import { LoadError, Loading } from "@/components/states";
import type { EvalSummary } from "@/lib/api";
import { useApi } from "@/lib/use-api";

export function Improve({
  projectId,
  selected,
  setSelected,
  go,
}: {
  projectId: string;
  selected: string;
  setSelected: (id: string) => void;
  go: () => void;
}) {
  const base = `/projects/${projectId}`;
  const evals = useApi<EvalSummary[]>(`${base}/evaluations`);
  if (evals.error) return <LoadError message={evals.error} retry={evals.reload} />;
  if (!evals.data) return <Loading what="runs" />;
  const current = evals.data.find((e) => e.id === selected) ?? evals.data[0];

  if (!current)
    return (
      <Empty art="improve" title="Improve your results" text="Settings are changed one at a time and tried on your questions. Run a test first.">
        <button onClick={go} className="btn">
          Go to Test
        </button>
      </Empty>
    );

  return (
    <div className="min-h-0 flex-1 overflow-auto bg-panel p-6 md:p-10">
      <div className="enter mx-auto max-w-3xl space-y-6">
        <label className="flex flex-wrap items-center gap-2 text-muted">
          Improve on
          <select value={current.id} onChange={(e) => setSelected(e.target.value)} className="field w-auto max-w-full">
            {evals.data.map((e) => (
              <option key={e.id} value={e.id}>
                {e.dataset_name}: {e.label} ({new Date(e.created_at).toLocaleTimeString()})
              </option>
            ))}
          </select>
        </label>
        <Optimize key={current.id} base={base} evalId={current.id} />
      </div>
    </div>
  );
}
