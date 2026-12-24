"use client";

import { useEffect, useState } from "react";
import { ChunkPreview } from "@/components/chunk-preview";
import { Sheets } from "@/components/sheets";
import { LoadError, Loading } from "@/components/states";
import { api, post, type Doc, type Index } from "@/lib/api";
import { useApi } from "@/lib/use-api";

export function Documents({ projectId }: { projectId: string }) {
  const base = `/projects/${projectId}`;
  const docs = useApi<Doc[]>(`${base}/documents`);
  const indexes = useApi<Index[]>(`${base}/indexes`);
  const [size, setSize] = useState(200);
  const [overlap, setOverlap] = useState(30);
  const [headings, setHeadings] = useState(false);
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const [over, setOver] = useState(false);
  const [queue, setQueue] = useState<{ name: string; state: "waiting" | "reading" | "added" | "failed" }[]>([]);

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
    if (!files.length) return;
    setQueue(files.map((file) => ({ name: file.name, state: "waiting" })));
    const mark = (at: number, state: "reading" | "added" | "failed") =>
      setQueue((now) => now.map((item, i) => (i === at ? { ...item, state } : item)));
    run("Reading files…", async () => {
      const failed: string[] = [];
      for (const [at, file] of files.entries()) {
        mark(at, "reading");
        const body = new FormData();
        body.append("file", file);
        await api(`${base}/documents`, { method: "POST", body }).then(
          () => mark(at, "added"),
          (e: Error) => {
            mark(at, "failed");
            failed.push(`${file.name}: ${e.message}`);
          },
        );
      }
      if (failed.length) throw new Error(failed.join(" "));
      setQueue([]);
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
        className="range mt-2"
      />
    </label>
  );

  const pick = (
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
  );
  const drop = {
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: (e: React.DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(false);
      upload(Array.from(e.dataTransfer.files));
    },
  };
  const progress = queue.length > 0 && (
    <ul aria-live="polite" className="w-full max-w-sm space-y-1 text-left">
      {queue.map((item, i) => (
        <li key={i} className="enter flex items-center gap-3 rounded-md border border-line bg-canvas px-3 py-2 text-ink">
          <span className="min-w-0 flex-1 truncate">{item.name}</span>
          <span className={`text-xs ${item.state === "failed" ? "text-bad" : "text-muted"} ${item.state === "reading" ? "shimmer" : ""}`}>
            {item.state}
          </span>
        </li>
      ))}
    </ul>
  );

  if (docs.data.length === 0 && indexes.data.length === 0)
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-4 md:p-6" {...drop}>
        <div
          className={`group flex min-h-80 flex-1 flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed p-6 text-center transition-colors duration-300 ${over ? "border-ink bg-ink text-white" : "border-line bg-panel hover:border-ink"}`}
        >
          <Sheets open={over} />
          <p className="mt-1 text-3xl font-bold tracking-tighter md:text-4xl">{over ? "Let go to add them" : "Drop your files here"}</p>
          <label className="btn cursor-pointer px-7 py-2.5 text-base focus-within:outline-2 focus-within:outline-offset-2">
            {busy || "Choose files"}
            {pick}
          </label>
          <p className={`text-xs ${over ? "text-white/70" : "text-muted"}`}>PDF, TXT or Markdown. Up to 4 MB each, 20 per project.</p>
          {progress}
          <p aria-live="polite" className="text-bad">
            {problem}
          </p>
        </div>
        <ol aria-label="What happens next" className="relative grid shrink-0 grid-cols-2 gap-x-4 gap-y-3 border-t-2 border-line pt-3 md:grid-cols-4">
          <span aria-hidden="true" className="travel absolute -top-[5px] size-2 -translate-x-1/2 rounded-full bg-ink" />
          {[
            ["Read", "Text is taken from each file"],
            ["Cut", "Split into chunks you size"],
            ["Index", "Each chunk is embedded"],
            ["Ask", "Question your documents"],
          ].map(([name, text]) => (
            <li key={name}>
              <p className="font-bold">{name}</p>
              <p className="text-xs text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto md:flex-row md:overflow-hidden">
      <aside className="space-y-8 border-b border-line bg-panel p-6 md:w-80 md:shrink-0 md:overflow-auto md:border-r md:border-b-0">
        <section>
          <h2 className="mb-2 font-bold">Documents</h2>
          <label
            {...drop}
            className={`group block cursor-pointer rounded-xl border-2 border-dashed px-3 py-4 text-center transition-colors focus-within:border-ink ${over ? "border-ink bg-ink text-white" : "border-line bg-canvas hover:border-ink"}`}
          >
            <span className="block text-2xl leading-none transition-transform duration-300 group-hover:-translate-y-1">↑</span>
            <span className="mt-1 block font-bold">{busy === "Reading files…" ? busy : "Add files"}</span>
            <span className={`block text-xs ${over ? "text-white/70" : "text-muted"}`}>PDF, TXT or Markdown</span>
            {pick}
          </label>
          <div className="mt-2">{progress}</div>
          <ul className="mt-2 space-y-1">
            {docs.data.map((doc) => (
              <li key={doc.id} className="enter group flex items-center gap-3 rounded-lg border border-line bg-canvas p-2 transition-colors hover:border-ink">
                <span className="grid size-9 shrink-0 place-items-center rounded-md bg-ink text-[10px] font-bold text-white uppercase">
                  {doc.filename.split(".").pop()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{doc.filename}</span>
                  <span className="block text-xs text-muted tabular-nums">{doc.char_count.toLocaleString()} characters</span>
                </span>
                <button
                  onClick={() => remove(`documents/${doc.id}`, doc.filename)}
                  aria-label={`Delete ${doc.filename}`}
                  className="px-2 text-lg leading-none text-muted transition-opacity hover:text-bad focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </section>

        {docs.data.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-semibold">Chunking</h2>
            {slider("Chunk size (tokens)", size, 30, 500, (v) => {
              setSize(v);
              setOverlap(Math.min(overlap, Math.floor(v / 20) * 10));
            })}
            {slider("Overlap (tokens)", overlap, 0, Math.floor(size / 20) * 10, setOverlap)}
            <label className="flex cursor-pointer gap-2">
              <input type="checkbox" checked={headings} onChange={(e) => setHeadings(e.target.checked)} className="mt-1 size-4 accent-ink" />
              <span>
                Add headings to chunks
                <span className="block text-xs text-muted">Each passage keeps its file name and section.</span>
              </span>
            </label>
            <button
              disabled={!!busy || building}
              onClick={() =>
                run("Starting…", async () => {
                  await post<Index>(`${base}/indexes`, {
                    name: `${size} tokens, ${overlap} overlap${headings ? ", headings" : ""}`,
                    chunk_size: size,
                    chunk_overlap: overlap,
                    headings,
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
