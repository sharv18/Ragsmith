import type { Run } from "@/lib/api";

/** One answered question. Used for a fresh answer and for history. */
export function RunView({ run }: { run: Run }) {
  const facts = [
    run.model,
    run.latency_ms !== null && `${Math.round(run.latency_ms)} ms`,
    run.input_tokens !== null && run.output_tokens !== null && `${run.input_tokens + run.output_tokens} tokens`,
  ].filter(Boolean);

  return (
    <article className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-lg font-semibold">{run.query}</h2>
        <p className={`mt-3 text-base leading-relaxed whitespace-pre-wrap ${run.answer ? "" : "text-muted"}`}>
          {run.answer ?? "No answer was reported."}
        </p>
        {facts.length > 0 && <p className="mt-3 text-muted tabular-nums">{facts.join(", ")}</p>}
      </div>
      <Sources chunks={run.chunks} />
    </article>
  );
}

export function Sources({ chunks }: { chunks: Pick<Run["chunks"][number], "content" | "source" | "score">[] }) {
  return (
    <div>
      <h3 className="mb-2 font-semibold">{chunks.length ? "Sources used" : "No chunks were reported"}</h3>
      {chunks.map((chunk, i) => (
        <details key={i} open={i === 0} className="border-t border-line py-2">
          <summary className="cursor-pointer">
            {i + 1}. {chunk.source ?? "Unnamed source"}
            {chunk.score !== null && <span className="ml-2 text-muted tabular-nums">score {chunk.score}</span>}
          </summary>
          <p className="mt-2 rounded-md bg-panel p-3 leading-relaxed wrap-break-word whitespace-pre-wrap">{chunk.content}</p>
        </details>
      ))}
    </div>
  );
}
