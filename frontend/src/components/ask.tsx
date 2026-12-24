"use client";

import { useState } from "react";
import { RunView } from "@/components/run-view";
import { LoadError, Loading } from "@/components/states";
import { post, type Doc, type Index, type Run, type RunPage } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const PAGE = 50;

export function Ask({ projectId, go }: { projectId: string; go: () => void }) {
  const base = `/projects/${projectId}`;
  const indexes = useApi<Index[]>(`${base}/indexes`);
  const [offset, setOffset] = useState(0);
  const [chosen, setChosen] = useState("");
  const [selected, setSelected] = useState("");
  const [pending, setPending] = useState("");
  const docs = useApi<Doc[]>(`${base}/documents`);
  const history = useApi<RunPage>(`${base}/runs?limit=${PAGE}&offset=${offset}`);

  const error = indexes.error ?? history.error;
  if (error) return <LoadError message={error} retry={() => (indexes.reload(), history.reload())} />;
  if (!indexes.data) return <Loading what="questions" />;
  const ready = indexes.data.filter((i) => i.status === "ready");
  const index = ready.find((i) => i.id === chosen) ?? ready[0];
  const data = history.data;

  const open = (id: string) => (setSelected(id), setPending(""));
  const idle = !pending && !selected;

  return (
    <div className="flex min-h-0 flex-1 flex-col-reverse overflow-auto md:flex-row md:overflow-hidden">
      {data && data.total > 0 && (
        <aside className="border-t border-line bg-panel md:w-72 md:shrink-0 md:overflow-auto md:border-t-0 md:border-r">
          <div className="flex items-center justify-between px-5 pt-5 pb-2">
            <h2 className="font-bold">Past questions</h2>
            {selected && (
              <button onClick={() => open("")} className="link">
                New
              </button>
            )}
          </div>
          <ul>
            {data.items.map((run) => (
              <li key={run.id}>
                <button onClick={() => open(run.id)} aria-current={selected === run.id} className="row">
                  <span className="line-clamp-2">{run.query}</span>
                  <span className="mt-1 block text-xs text-muted">{new Date(run.created_at).toLocaleString()}</span>
                </button>
              </li>
            ))}
          </ul>
          {data.total > PAGE && (
            <p className="flex gap-4 px-5 py-3">
              {offset > 0 && (
                <button onClick={() => setOffset(offset - PAGE)} className="link">
                  Newer
                </button>
              )}
              {offset + PAGE < data.total && (
                <button onClick={() => setOffset(offset + PAGE)} className="link">
                  Older
                </button>
              )}
            </p>
          )}
        </aside>
      )}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-auto">
        <div className="flex min-h-0 flex-1 basis-0 flex-col overflow-auto p-6 pb-4 md:px-10">
          <div className={`mx-auto flex w-full max-w-3xl flex-col ${idle ? "my-auto text-center" : ""}`}>
            {pending ? (
              <Pending question={pending} />
            ) : selected ? (
              <Selected key={selected} path={`${base}/runs/${selected}`} />
            ) : (
              <div className="enter">
                <Bars className="mx-auto h-9" />
                <p className="mt-4 text-4xl font-bold tracking-tighter text-balance md:text-5xl">{index ? "What do you want to know?" : "Ask your documents."}</p>
                <p className="mt-2 text-base text-muted">Every answer comes with the passages it was built from.</p>
              </div>
            )}
          </div>
        </div>
        <div className="shrink-0 px-4 pb-4 md:px-10">
          <div className="mx-auto max-w-3xl">
            <Composer
              path={index && `${base}/indexes/${index.id}/ask`}
              indexes={ready}
              indexId={index?.id ?? ""}
              choose={setChosen}
              sending={setPending}
              asked={(run) => {
                open(run.id);
                setOffset(0);
                history.reload();
              }}
            />
          </div>
        </div>
        <div className={`min-h-0 basis-0 overflow-hidden px-4 transition-all duration-500 ease-out md:px-10 ${idle ? "grow opacity-100" : "grow-0 opacity-0"}`}>
          {idle && (index ? <Files names={docs.data?.map((doc) => doc.filename) ?? []} /> : <Start hasFiles={!!docs.data?.length} go={go} />)}
        </div>
      </div>
    </div>
  );
}

/** The logo's three bars, moving. */
function Bars({ className }: { className: string }) {
  return (
    <span aria-hidden="true" className={`flex w-fit items-stretch gap-1.5 ${className}`}>
      {["bg-ink", "bg-bad", "bg-ink"].map((color, i) => (
        <span key={i} className={`equalize w-2 rounded-full ${color}`} style={{ animationDelay: `${i * -0.3}s` }} />
      ))}
    </span>
  );
}

function Files({ names }: { names: string[] }) {
  if (!names.length) return null;
  return (
    <ul aria-label="Files answers come from" className="mx-auto flex max-w-3xl flex-wrap justify-center gap-2">
      {names.map((name, i) => (
        <li key={name} className="enter rounded-full border border-line px-3 py-1 text-xs text-muted" style={{ animationDelay: `${i * 60}ms` }}>
          {name}
        </li>
      ))}
    </ul>
  );
}

/** What is still needed before a question can be asked. */
function Start({ hasFiles, go }: { hasFiles: boolean; go: () => void }) {
  const steps = [
    ["Add files", hasFiles],
    ["Build an index", false],
    ["Ask", false],
  ] as const;
  const next = hasFiles ? 1 : 0;

  return (
    <div className="mx-auto max-w-3xl text-center">
      <ol className="flex items-center justify-center gap-2 text-xs">
        {steps.map(([label, done], i) => (
          <li key={label} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden="true" className="h-px w-6 bg-line" />}
            <span className={`rounded-full border px-3 py-1 font-bold ${i === next ? "border-ink" : "border-line text-muted"}`}>
              {label}
              {done && " ✓"}
            </span>
          </li>
        ))}
      </ol>
      <button onClick={go} className="btn mt-3 px-6">
        {hasFiles ? "Build an index" : "Add files"}
      </button>
    </div>
  );
}

function Question({ text }: { text: string }) {
  return <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-ink px-4 py-3 text-base text-white">{text}</p>;
}

function Pending({ question }: { question: string }) {
  return (
    <div className="enter space-y-6">
      <Question text={question} />
      <div role="status" className="space-y-3">
        <Bars className="h-6" />
        <p className="text-muted">Finding passages, then writing the answer…</p>
        {["w-11/12", "w-full", "w-2/3"].map((width, i) => (
          <span key={width} className={`shimmer block h-3 rounded-full bg-line ${width}`} style={{ animationDelay: `${i * 150}ms` }} />
        ))}
      </div>
    </div>
  );
}

function Selected({ path }: { path: string }) {
  const { data, error, reload } = useApi<Run>(path);
  if (error) return <LoadError message={error} retry={reload} />;
  return data ? (
    <div className="enter pb-4">
      <RunView run={data} />
    </div>
  ) : (
    <Loading what="answer" />
  );
}

const METHODS = [
  ["similarity", "Most similar"],
  ["mmr", "Varied"],
  ["hybrid", "Meaning and keywords"],
];

/** The question box and its retrieval settings. Without `path` there is nothing to ask yet. */
function Composer({
  path,
  indexes,
  indexId,
  choose,
  sending,
  asked,
}: {
  path?: string;
  indexes: Index[];
  indexId: string;
  choose: (id: string) => void;
  sending: (question: string) => void;
  asked: (run: Run) => void;
}) {
  const [question, setQuestion] = useState("");
  const [topK, setTopK] = useState(3);
  const [method, setMethod] = useState("similarity");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!path || busy || !question.trim()) return;
    setBusy(true);
    setProblem("");
    sending(question);
    try {
      asked(await post<Run>(path, { question, top_k: topK, method }));
      setQuestion("");
    } catch (error) {
      sending("");
      setProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const step = "size-7 rounded-md border border-white/25 font-bold transition-colors hover:border-white disabled:opacity-40";

  return (
    <form onSubmit={submit}>
      <p aria-live="polite" className="mb-1 text-bad">
        {problem}
      </p>
      <div className="rounded-2xl bg-ink p-3 text-white shadow-lg shadow-black/10 transition duration-300 focus-within:-translate-y-0.5 focus-within:shadow-2xl focus-within:shadow-black/25 [&_:focus-visible]:outline-white">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={!path}
          required
          maxLength={2000}
          aria-label="Question"
          placeholder={path ? "Ask a question" : "Build an index to ask a question"}
          className="w-full bg-transparent px-2 py-2 text-lg outline-none placeholder:text-white/45"
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
          <div role="group" aria-label="Retrieval method" className="flex flex-wrap rounded-lg bg-white/10 p-0.5">
            {METHODS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                disabled={!path}
                aria-pressed={method === value}
                onClick={() => setMethod(value)}
                className="rounded-md px-2.5 py-1 text-xs font-medium text-white/65 transition-colors aria-pressed:bg-white aria-pressed:text-ink disabled:opacity-50"
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-xs">
            <button type="button" aria-label="Fewer passages" disabled={!path || topK <= 1} onClick={() => setTopK(topK - 1)} className={step}>
              −
            </button>
            <span className="tabular-nums">
              {topK} {topK === 1 ? "passage" : "passages"}
            </span>
            <button type="button" aria-label="More passages" disabled={!path || topK >= 10} onClick={() => setTopK(topK + 1)} className={step}>
              +
            </button>
          </div>
          {indexes.length > 1 && (
            <select value={indexId} onChange={(e) => choose(e.target.value)} aria-label="Index" className="rounded-md border border-white/25 bg-ink px-2 py-1 text-xs">
              {indexes.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          )}
          <button disabled={!path || busy} className="ml-auto rounded-lg bg-white px-6 py-2 font-bold text-ink transition hover:bg-white/85 active:scale-[0.97] disabled:opacity-40">
            {busy ? "Answering…" : "Ask ↑"}
          </button>
        </div>
      </div>
    </form>
  );
}
