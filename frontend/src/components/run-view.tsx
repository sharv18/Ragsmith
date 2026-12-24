import type { Run } from "@/lib/api";

/** One answered question. Used for a fresh answer and for history. */
export function RunView({ run }: { run: Run }) {
  const facts = [
    run.model,
    run.latency_ms !== null && `${Math.round(run.latency_ms)} ms`,
    run.input_tokens !== null && run.output_tokens !== null && `${run.input_tokens + run.output_tokens} tokens`,
  ].filter(Boolean);

  return (
    <article className="space-y-6">
      <h2 className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-ink px-4 py-3 text-base text-white">{run.query}</h2>
      <div>
        <p className={`text-lg leading-relaxed whitespace-pre-wrap ${run.answer ? "" : "text-muted"}`}>
          {run.answer
            ? run.answer.split(/(\s+)/).map((word, i) => (
                <span key={i} className="word" style={{ animationDelay: `${Math.min(i * 12, 1400)}ms` }}>
                  {word}
                </span>
              ))
            : "No answer was reported."}
        </p>
        {facts.length > 0 && <p className="mt-3 text-xs text-muted tabular-nums">{facts.join(", ")}</p>}
      </div>
      <Sources chunks={run.chunks} />
    </article>
  );
}

export function Sources({ chunks }: { chunks: Pick<Run["chunks"][number], "content" | "source" | "score">[] }) {
  return (
    <div>
      <h3 className="mb-2 font-bold">{chunks.length ? "Sources used" : "No chunks were reported"}</h3>
      {chunks.map((chunk, i) => (
        <details key={i} open={i === 0} className="fold enter border-t border-line py-2.5" style={{ animationDelay: `${i * 80}ms` }}>
          <summary className="flex cursor-pointer items-center gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded bg-ink text-xs font-bold text-white tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate font-medium">{chunk.source ?? "Unnamed source"}</span>
            {/* Only similarity scores between 0 and 1 can be drawn; other apps may use other scales. */}
            {chunk.score !== null && chunk.score >= 0 && chunk.score <= 1 && (
              <span aria-hidden="true" className="h-1.5 w-24 overflow-hidden rounded-full bg-line">
                <span className="meter block h-full bg-ink" style={{ width: `${chunk.score * 100}%` }} />
              </span>
            )}
            {chunk.score !== null && <span className="text-xs text-muted tabular-nums">score {chunk.score}</span>}
          </summary>
          <p className="mt-2 rounded-md bg-panel p-3 leading-relaxed wrap-break-word whitespace-pre-wrap">{chunk.content}</p>
        </details>
      ))}
    </div>
  );
}
