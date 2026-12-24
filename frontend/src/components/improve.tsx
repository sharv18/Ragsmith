"use client";

import { Optimize } from "@/components/optimize";
import { LoadError, Loading } from "@/components/states";
import type { EvalSummary } from "@/lib/api";
import { useApi } from "@/lib/use-api";

export function Improve({
  projectId,
  selected,
  setSelected,
}: {
  projectId: string;
  selected: string;
  setSelected: (id: string) => void;
}) {
  const base = `/projects/${projectId}`;
  const evals = useApi<EvalSummary[]>(`${base}/evaluations`);
  if (evals.error) return <LoadError message={evals.error} retry={evals.reload} />;
  if (!evals.data) return <Loading what="runs" />;
  const current = evals.data.find((e) => e.id === selected) ?? evals.data[0];

  return (
    <div className="min-h-0 flex-1 overflow-auto p-6 md:p-10">
      <div className="enter mx-auto max-w-3xl space-y-6">
        {!current ? (
          <p className="text-muted">Run a benchmark on the Test page first.</p>
        ) : (
          <>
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
          </>
        )}
      </div>
    </div>
  );
}
