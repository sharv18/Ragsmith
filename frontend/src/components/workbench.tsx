"use client";

import { useEffect, useState } from "react";
import { ChunkPreview } from "@/components/chunk-preview";
import { RunView } from "@/components/run-view";
import { LoadError, Loading } from "@/components/states";
import { api, post, type Doc, type Index, type Run } from "@/lib/api";
import { useApi } from "@/lib/use-api";

export function Workbench({ projectId }: { projectId: string }) {
  const base = `/projects/${projectId}`;
  const docs = useApi<Doc[]>(`${base}/documents`);
  const indexes = useApi<Index[]>(`${base}/indexes`);
  const [size, setSize] = useState(200);
  const [overlap, setOverlap] = useState(30);
  const [previewing, setPreviewing] = useState(false);
  const [chosen, setChosen] = useState("");
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");

  const building = indexes.data?.some((i) => i.status === "building");
  const { reload } = indexes;
  useEffect(() => {
    if (!building) return;
    const timer = setInterval(reload, 1000);
    return () => clearInterval(timer);
  }, [building, reload]);

  const error = docs.error ?? indexes.error;
  if (error) return <LoadError message={error} retry={() => (docs.reload(), indexes.reload())} />;
  if (!docs.data || !indexes.data) return <Loading what="workbench" />;

  const ready = indexes.data.filter((i) => i.status === "ready");
  const active = ready.find((i) => i.id === chosen) ?? ready[0];

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    setProblem("");
    try {
      await action();
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy("");
      docs.reload();
      indexes.reload();
    }
  }

  function upload(files: File[]) {
    run("Reading files…", async () => {
      const failed: string[] = [];
      for (const file of files) {
        const body = new FormData();
        body.append("file", file);
        await api(`${base}/documents`, { method: "POST", body }).catch((e: Error) =>
          failed.push(`${file.name}: ${e.message}`),
        );
      }
      if (failed.length) throw new Error(failed.join(" "));
    });
  }

  function remove(path: string, name: string) {
    if (!window.confirm(`Delete ${name}?`)) return;
    run("", async () => {
      await api(`${base}/${path}`, { method: "DELETE" });
    });
  }

  const slider = (label: string, value: number, min: number, max: number, change: (v: number) => void) => (
    <label className="block">
      <span className="flex justify-between">
        {label}
        <span className="tabular-nums">{value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={10}
        value={value}
        onChange={(e) => {
          change(Number(e.target.value));
          setPreviewing(true);
        }}
        className="w-full accent-accent"
      />
    </label>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto md:flex-row md:overflow-hidden">
      <aside className="space-y-8 border-b border-line bg-panel p-6 md:w-80 md:shrink-0 md:overflow-auto md:border-r md:border-b-0">
        <section>
          <h2 className="mb-2 font-semibold">Documents</h2>
          <ul>
            {docs.data.map((doc) => (
              <li key={doc.id} className="flex justify-between gap-3 py-1">
                <span className="truncate">{doc.filename}</span>
                <button onClick={() => remove(`documents/${doc.id}`, doc.filename)} aria-label={`Delete ${doc.filename}`} className="link">
                  Delete
                </button>
              </li>
            ))}
          </ul>
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              upload(Array.from(e.dataTransfer.files));
            }}
            className="btn-quiet mt-2 block cursor-pointer text-center focus-within:border-accent"
          >
            {busy === "Reading files…" ? busy : "Add files"}
            <input
              type="file"
              multiple
              accept=".pdf,.txt,.md"
              disabled={!!busy}
              onChange={(e) => {
                upload(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
              className="sr-only"
            />
          </label>
          <p className="mt-1 text-xs text-muted">PDF, TXT or Markdown. Drop them on the button too.</p>
        </section>

        {docs.data.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-semibold">Chunking</h2>
            {slider("Chunk size (tokens)", size, 30, 500, (v) => {
              setSize(v);
              setOverlap(Math.min(overlap, Math.floor(v / 20) * 10));
            })}
            {slider("Overlap (tokens)", overlap, 0, Math.floor(size / 20) * 10, setOverlap)}
            <button
              disabled={!!busy || building}
              onClick={() =>
                run("Starting…", async () => {
                  const created = await post<Index>(`${base}/indexes`, {
                    name: `${size} tokens, ${overlap} overlap`,
                    chunk_size: size,
                    chunk_overlap: overlap,
                  });
                  setChosen(created.id);
                  setPreviewing(false);
                })
              }
              className="btn w-full"
            >
              {building ? "Building…" : "Build index"}
            </button>
          </section>
        )}

        {indexes.data.length > 0 && (
          <section>
            <h2 className="mb-2 font-semibold">Indexes</h2>
            <ul className="space-y-1">
              {indexes.data.map((index) => (
                <li key={index.id} className="flex items-start gap-2">
                  <label className="flex min-w-0 flex-1 items-start gap-2">
                    <input
                      type="radio"
                      name="index"
                      disabled={index.status !== "ready"}
                      checked={active?.id === index.id}
                      onChange={() => {
                        setChosen(index.id);
                        setPreviewing(false);
                      }}
                      className="mt-1 accent-accent"
                    />
                    <span className="min-w-0">
                      <span className="block">{index.name}</span>
                      <span className={`block text-xs ${index.status === "failed" ? "text-bad" : "text-muted"}`}>
                        {index.status === "ready" && `${index.chunk_count} chunks`}
                        {index.status === "building" && `${index.embedded_count} of ${index.chunk_count} chunks embedded`}
                        {index.status === "failed" && index.error}
                      </span>
                    </span>
                  </label>
                  <button onClick={() => remove(`indexes/${index.id}`, index.name)} aria-label={`Delete index ${index.name}`} className="link">
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p aria-live="polite" className="text-bad">
          {problem}
        </p>
      </aside>

      <div className="min-w-0 flex-1 p-6 md:overflow-auto">
        {docs.data.length === 0 ? (
          <p className="text-muted">Add a document to start.</p>
        ) : previewing || !active ? (
          <ChunkPreview
            base={base}
            docs={docs.data}
            size={size}
            overlap={overlap}
            close={active ? () => setPreviewing(false) : undefined}
          />
        ) : (
          <Ask key={active.id} path={`${base}/indexes/${active.id}/ask`} />
        )}
      </div>
    </div>
  );
}

function Ask({ path }: { path: string }) {
  const [topK, setTopK] = useState(3);
  const [method, setMethod] = useState("similarity");
  const [answer, setAnswer] = useState<Run>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = String(new FormData(event.currentTarget).get("question"));
    setBusy(true);
    setProblem("");
    try {
      setAnswer(await post<Run>(path, { question, top_k: topK, method }));
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="max-w-3xl space-y-3">
        <div className="flex gap-2">
          <input name="question" required maxLength={2000} aria-label="Question" placeholder="Ask your documents a question" className="field text-base" />
          <button disabled={busy} className="btn shrink-0">
            {busy ? "Answering…" : "Ask"}
          </button>
        </div>
        <details>
          <summary className="link cursor-pointer">Retrieval settings</summary>
          <div className="mt-2 flex flex-wrap gap-4">
            <label className="flex items-center gap-2">
              Chunks to retrieve
              <input type="number" min={1} max={10} value={topK} onChange={(e) => setTopK(Number(e.target.value))} className="field w-20" />
            </label>
            <label className="flex items-center gap-2">
              Method
              <select value={method} onChange={(e) => setMethod(e.target.value)} className="field w-auto">
                <option value="similarity">Most similar</option>
                <option value="mmr">Similar but varied</option>
              </select>
            </label>
          </div>
        </details>
        <p aria-live="polite" className="text-bad">
          {problem}
        </p>
      </form>
      {answer && <RunView run={answer} />}
    </div>
  );
}
