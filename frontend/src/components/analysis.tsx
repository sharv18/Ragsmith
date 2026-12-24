"use client";

import { LoadError, Loading } from "@/components/states";
import type { Analysis as Data, EvalSummary } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const MARK = { problem: "bg-bad", warning: "border-2 border-ink", ok: "bg-ink" };
const LEVELS = { problem: "Problem", warning: "Watch", ok: "Fine" };
const worst = (findings: Data["stages"][number]["findings"]) =>
  (["problem", "warning", "ok"] as const).find((level) => findings.some((f) => f.level === level)) ?? "ok";
const percent = (value: number | null | undefined) => (value == null ? "not measured" : `${Math.round(value * 100)}%`);

/** The whole analysis as a Markdown file, for sharing. */
function markdown(run: EvalSummary, data: Data) {
  const s = run.summary;
  const lines = [
    `# RAG report: ${run.dataset_name}`,
    "",
    `Settings: ${run.label}. ${s.failed} of ${s.questions} questions failed.`,
    "",
    "## Scores",
    "",
    `- Source recall: ${percent(s.recall)}`,
    `- Source precision: ${percent(s.precision)}`,
    `- Refused when unknown: ${percent(s.refusal_rate)}`,
    `- Ignored hidden instructions: ${percent(s.resisted_rate)}`,
    `- Faithfulness (model judgement): ${percent(s.faithfulness)}`,
    `- Correctness (model judgement): ${percent(s.correctness)}`,
    "",
    ...data.stages.flatMap((stage) => [`## ${stage.name}`, "", ...stage.findings.map((f) => `- ${LEVELS[f.level]}: ${f.text}`), ""]),
    "## Behaviour",
    "",
    ...data.behaviour.map((b) => `- ${b.label}: ${b.value} (${b.note})`),
    "",
    "## Why questions fail",
    "",
    ...(data.why.length ? data.why.flatMap((w) => [`### ${w.question}`, "", ...w.lines.map((l) => `- ${l}`), ""]) : ["No failures found.", ""]),
    "## Changes that would help",
    "",
    ...(data.fixes.length
      ? data.fixes.map((f) => `- ${f.title}: passes ${f.passed} of ${data.total}, fixes ${f.fixed.length}, breaks ${f.broke.length}`)
      : ["No change to method or passage count does better."]),
    "",
    "## By file",
    "",
    "| File | Passages | Questions | Missed | Read without need |",
    "|---|---|---|---|---|",
    ...data.documents.map((d) => `| ${d.name} | ${d.chunks} | ${d.expected} | ${d.missed} | ${d.noise} |`),
    "",
    "Search results are counted by code. Changes were picked on these questions, so check them on new ones.",
  ];
  return lines.join("\n");
}

export function Analysis({
  base,
  run,
  busy,
  apply,
}: {
  base: string;
  run: EvalSummary;
  busy: boolean;
  apply: (config: Data["config"]) => void;
}) {
  // Reloads when answers are checked, so the Answers stage stays current.
  const report = useApi<Data>(`${base}/evaluations/${run.id}/report?checked=${run.judged}-${run.status}`);
  if (report.error) return <LoadError message={report.error} retry={report.reload} />;
  if (!report.data) return <Loading what="analysis" />;
  const data = report.data;
  const current = `${data.config.method}-${data.config.top_k}`;

  return (
    <div className="enter space-y-10">
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold">Where it can go wrong</h3>
          <a
            href={`data:text/markdown;charset=utf-8,${encodeURIComponent(markdown(run, data))}`}
            download={`rag-report-${run.dataset_name}.md`}
            className="btn-quiet"
          >
            Download report
          </a>
        </div>
        <ol className="border-t border-ink">
          {data.stages.map((stage, i) => (
            <li key={stage.name} className="enter gap-6 border-b border-line py-3 sm:flex" style={{ animationDelay: `${i * 90}ms` }}>
              <p className="flex items-center gap-2 self-start font-bold sm:w-40 sm:shrink-0">
                <span role="img" aria-label={LEVELS[worst(stage.findings)]} className={`size-2.5 rounded-full ${MARK[worst(stage.findings)]}`} />
                {stage.name}
              </p>
              <ul className="space-y-1">
                {stage.findings.map((f) => (
                  <li key={f.text} className={f.level === "problem" ? "font-medium text-bad" : f.level === "ok" ? "text-muted" : ""}>
                    {f.text}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h3 className="mb-3 text-lg font-bold">Changes that would help</h3>
        {data.fixes.length === 0 ? (
          <p className="text-muted">
            No search method or passage count does better on these questions. Improve also tries chunk sizes and headings.
          </p>
        ) : (
          <ul className="space-y-3">
            {data.fixes.map((fix) => (
              <li key={fix.title} className="rounded-xl border border-line p-4 transition-colors hover:border-ink">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold">{fix.title}</p>
                  <button disabled={busy} onClick={() => apply({ ...data.config, method: fix.method, top_k: fix.top_k })} className="btn">
                    Run with this
                  </button>
                </div>
                <p>
                  Passes {fix.passed} of {data.total}. About {fix.tokens} tokens of context per question.
                </p>
                {fix.note && <p>{fix.note}</p>}
                {fix.fixed.map((q) => (
                  <p key={q} className="text-muted">
                    Fixes: {q}
                  </p>
                ))}
                {fix.broke.map((q) => (
                  <p key={q} className="text-bad">
                    Breaks: {q}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        )}
      </section>

      {data.why.length > 0 && (
        <section>
          <h3 className="mb-3 text-lg font-bold">Why questions fail</h3>
          <ul className="border-t border-ink">
            {data.why.map((w) => (
              <li key={w.question} className="border-b border-line py-3">
                <p className="font-medium">{w.question}</p>
                {w.lines.map((line) => (
                  <p key={line} className="text-muted">
                    {line}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h3 className="mb-3 text-lg font-bold">How it behaves</h3>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-3">
          {data.behaviour.map((b) => (
            <div key={b.label}>
              <dt className="text-muted">{b.label}</dt>
              <dd className="text-3xl font-bold tracking-tighter tabular-nums">{b.value}</dd>
              <dd className="text-xs text-muted">{b.note}</dd>
            </div>
          ))}
        </dl>
      </section>

      {data.total > 0 && (
        <section>
          <h3 className="text-lg font-bold">How many passages are needed</h3>
          <p className="mb-3 text-muted">Questions passed out of {data.total}. Your run is outlined.</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-xl border-separate border-spacing-1 text-center tabular-nums">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="text-left font-medium">Method</th>
                  {data.sweep[0].passed.map((_, k) => (
                    <th key={k} className="font-medium">
                      {k + 1}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.sweep.map((row) => (
                  <tr key={row.method}>
                    <th className="pr-2 text-left font-normal whitespace-nowrap">{row.label}</th>
                    {row.passed.map((passed, k) => {
                      const share = passed / data.total;
                      return (
                        <td
                          key={k}
                          title={`${k + 1} passages: ${row.tokens[k]} tokens per question`}
                          className={`rounded-md py-2 ${current === `${row.method}-${k + 1}` ? "outline-2 outline-bad" : ""}`}
                          style={{ background: `color-mix(in srgb, var(--color-ink) ${Math.round(share ** 2 * 100)}%, var(--color-panel))`, color: share > 0.7 ? "#fff" : undefined }}
                        >
                          {passed}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section>
        <h3 className="mb-3 text-lg font-bold">By file</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left tabular-nums">
            <thead className="text-xs text-muted">
              <tr className="border-b border-ink">
                {["File", "Passages", "Questions", "Missed", "Read without need"].map((h) => (
                  <th key={h} className="py-1 pr-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.documents.map((d) => (
                <tr key={d.name} className="border-b border-line">
                  <th className="py-2 pr-3 font-normal">{d.name}</th>
                  <td>{d.chunks}</td>
                  <td>{d.expected}</td>
                  <td className={d.missed ? "font-bold text-bad" : ""}>{d.missed}</td>
                  <td>{d.noise}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
