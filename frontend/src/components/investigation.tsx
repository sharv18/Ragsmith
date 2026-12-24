import { useState } from "react";
import { api, type Diagnosis } from "@/lib/api";

const words = (cause: string) => cause.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());

export function Investigation({ path, saved }: { path: string; saved?: Diagnosis }) {
  const [fresh, setFresh] = useState<Diagnosis>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const report = fresh ?? saved;

  async function investigate() {
    setBusy(true);
    setProblem("");
    try {
      setFresh(await api<Diagnosis>(path, { method: "POST" }));
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={investigate} disabled={busy} className={report ? "link" : "btn"}>
          {busy ? "Investigating…" : report ? "Investigate again" : "Investigate"}
        </button>
        <p aria-live="polite" className="text-bad">
          {problem}
        </p>
      </div>

      {report && (
        <div className="space-y-3 rounded-md border border-line p-4">
          <h3 className="font-semibold">Likely causes (not tested yet)</h3>
          {!report.index_available && (
            <p className="text-muted">The index for this run is not available, so only the saved results were examined.</p>
          )}
          {report.hypotheses.length === 0 && (
            <p className="text-muted">The model gave no explanation that its evidence supports. Try again.</p>
          )}
          {report.hypotheses.map((h, i) => (
            <div key={i} className="border-t border-line pt-3">
              <p className="font-semibold">{words(h.cause)}</p>
              <p>{h.explanation}</p>
              <p className="mt-1">
                <span className="text-muted">To test it: </span>
                {h.experiment}
              </p>
              {h.evidence.map((id) => {
                const item = report.evidence.find((e) => e.id === id);
                return (
                  <details key={id} className="mt-1 text-muted">
                    <summary className="cursor-pointer">Evidence {id}</summary>
                    <p className="mt-1 rounded-md bg-panel p-3 text-xs wrap-break-word whitespace-pre-wrap">{item?.text}</p>
                  </details>
                );
              })}
            </div>
          ))}
          <details className="border-t border-line pt-3 text-muted">
            <summary className="cursor-pointer">
              Steps taken ({report.model}, {report.tokens} tokens)
            </summary>
            <ol className="mt-1 list-decimal pl-5 text-xs">
              {report.steps.map((step, i) => (
                <li key={i} className="wrap-break-word">
                  {step}
                </li>
              ))}
            </ol>
          </details>
        </div>
      )}
    </div>
  );
}
