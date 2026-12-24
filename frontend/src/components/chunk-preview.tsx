import { useEffect, useState } from "react";
import { Loading } from "@/components/states";
import { post, type Doc, type Preview } from "@/lib/api";

/** The document's text split with the current settings. Darker text is shared with the chunk before. */
export function ChunkPreview({
  base,
  docs,
  size,
  overlap,
  close,
}: {
  base: string;
  docs: Doc[];
  size: number;
  overlap: number;
  close?: () => void;
}) {
  const [docId, setDocId] = useState("");
  const [preview, setPreview] = useState<Preview>();
  const [error, setError] = useState("");
  const current = docs.find((d) => d.id === docId) ?? docs[0];

  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      post<Preview>(`${base}/preview`, { document_id: current.id, chunk_size: size, chunk_overlap: overlap }).then(
        (data) => live && (setPreview(data), setError("")),
        (e: Error) => live && setError(e.message),
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [base, current.id, size, overlap]);

  return (
    <div className="max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">Chunk preview</h2>
        <select value={current.id} onChange={(e) => setDocId(e.target.value)} aria-label="Document to preview" className="field w-auto">
          {docs.map((d) => (
            <option key={d.id} value={d.id}>
              {d.filename}
            </option>
          ))}
        </select>
        {preview && <span className="text-muted">{preview.chunks.length} chunks</span>}
        {close && (
          <button onClick={close} className="link ml-auto">
            Back to questions
          </button>
        )}
      </div>
      {error ? (
        <p role="alert" className="text-bad">
          {error}
        </p>
      ) : !preview ? (
        <Loading what="preview" />
      ) : (
        <ol className="space-y-3">
          {preview.chunks.map((chunk, i) => {
            const shared = i ? Math.max(0, preview.chunks[i - 1].end - chunk.start) : 0;
            return (
              <li key={chunk.start} className="enter rounded-xl border border-line p-4 transition-colors hover:border-ink" style={{ animationDelay: `${Math.min(i, 12) * 50}ms` }}>
                <p className="text-xs text-muted">
                  Chunk {i + 1}, {chunk.tokens} tokens
                </p>
                <p className="leading-relaxed wrap-break-word whitespace-pre-wrap">
                  {shared > 0 && <mark className="bg-tint text-ink">{chunk.content.slice(0, shared)}</mark>}
                  {chunk.content.slice(shared)}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
