import { Machine, useLoop } from "@/components/machine";
import { Optimize } from "@/components/optimize";
import { LoadError, Loading } from "@/components/states";
import type { EvalSummary } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const TRIED = [
  ["Chunks retrieved", "A few more, or one fewer"],
  ["Retrieval method", "Most similar, similar but varied, or meaning and keywords"],
  ["Chunk size", "Half or double"],
  ["Overlap", "None, or a quarter of the chunk size"],
  ["Headings", "The file name and section heading added to every chunk"],
];

function Trying() {
  const frame = useLoop([3, 4]);
  return <Machine frame={frame} className="h-64 xl:w-96 xl:shrink-0" />;
}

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
      <div className="min-h-0 flex-1 overflow-auto p-6 md:p-8">
        <div className="flex flex-col gap-10 xl:flex-row">
        <div className="max-w-3xl flex-1">
          <h2 className="text-xl font-bold">What gets tried</h2>
          <dl className="mt-4 border-t border-ink">
            {TRIED.map(([setting, change]) => (
              <div key={setting} className="gap-6 border-b border-line py-4 sm:flex">
                <dt className="font-bold sm:w-48 sm:shrink-0">{setting}</dt>
                <dd className="text-muted">{change}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6">Changes are compared on your test questions, so run a test first.</p>
          <button onClick={go} className="btn mt-3">
            Go to Test
          </button>
        </div>
        <Trying />
        </div>
      </div>
    );

  return (
    <div className="min-h-0 flex-1 overflow-auto p-6 md:p-8">
      <div className="max-w-3xl space-y-6">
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
