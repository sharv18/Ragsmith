"use client";

import { useEffect, useState } from "react";
import { ChunkPreview } from "@/components/chunk-preview";
import { Machine, useLoop } from "@/components/machine";
import { LoadError, Loading } from "@/components/states";
import { api, post, type Doc, type Index } from "@/lib/api";
import { useApi } from "@/lib/use-api";

export function Documents({ projectId }: { projectId: string }) {
  const base = `/projects/${projectId}`;
  const docs = useApi<Doc[]>(`${base}/documents`);
  const indexes = useApi<Index[]>(`${base}/indexes`);
  const [size, setSize] = useState(200);
  const [overlap, setOverlap] = useState(30);
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const [over, setOver] = useState(false);
  const frame = useLoop([0, 1]);

  const building = indexes.data?.some((i) => i.status === "building");
  const { reload } = indexes;
  useEffect(() => {
    if (!building) return;
    const timer = setInterval(reload, 1000);
    return () => clearInterval(timer);
  }, [building, reload]);

  const error = docs.error ?? indexes.error;
  if (error) return <LoadError message={error} retry={() => (docs.reload(), indexes.reload())} />;
  if (!docs.data || !indexes.data) return <Loading what="documents" />;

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
        onChange={(e) => change(Number(e.target.value))}
        className="w-full accent-accent"
      />
    </label>
  );

  if (docs.data.length === 0 && indexes.data.length === 0)
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-auto lg:flex-row">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            upload(Array.from(e.dataTransfer.files));
          }}
          className={`flex min-h-80 flex-1 flex-col justify-end gap-8 p-8 transition-colors md:p-10 ${over ? "bg-ink text-white" : "bg-panel"}`}
        >
          <Machine frame={frame} className="max-h-64 min-h-28 flex-1" />
          <div>
          <p className="text-4xl font-bold tracking-tighter md:text-6xl">{over ? "Let go to add" : "Drop files here"}</p>
          <p className={`mt-3 text-base ${over ? "text-white/70" : "text-muted"}`}>PDF, TXT or Markdown. Up to 4 MB each, 20 per project.</p>
          <label className="btn mt-5 inline-block cursor-pointer px-6 py-3 text-base focus-within:outline-2 focus-within:outline-offset-2">
            {busy || "Choose files"}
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
          <p aria-live="polite" className="mt-2 text-bad">
            {problem}
          </p>
          </div>
        </div>
        <div className="p-8 lg:w-80 lg:shrink-0 lg:border-l lg:border-line">
          <h2 className="mb-3 font-bold">What happens next</h2>
          <ol className="border-t border-ink">
            {["The text is read from each file.", "It is cut into chunks. You choose the size.", "Each chunk is embedded and indexed.", "You can ask it questions."].map((step, i) => (
              <li key={step} className="flex gap-3 border-b border-line py-3">
                <span className="text-muted tabular-nums">{i + 1}</span>
                {step}
              </li>
            ))}
          </ol>
        </div>
      </div>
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
                  await post<Index>(`${base}/indexes`, {
                    name: `${size} tokens, ${overlap} overlap`,
                    chunk_size: size,
                    chunk_overlap: overlap,
                  });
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
                  <span className="min-w-0 flex-1">
                    <span className="block">{index.name}</span>
                    <span className={`block text-xs ${index.status === "failed" ? "text-bad" : "text-muted"}`}>
                      {index.status === "ready" && `${index.chunk_count} chunks, ready`}
                      {index.status === "building" && `${index.embedded_count} of ${index.chunk_count} chunks embedded`}
                      {index.status === "failed" && index.error}
                    </span>
                    {index.status === "building" && (
                      <progress value={index.embedded_count} max={index.chunk_count || 1} className="bar mt-1 w-full" />
                    )}
                  </span>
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
        ) : (
          <ChunkPreview base={base} docs={docs.data} size={size} overlap={overlap} />
        )}
      </div>
    </div>
  );
}
