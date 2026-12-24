import { useEffect } from "react";
import type { Dataset, Doc, EvalSummary, Index } from "@/lib/api";
import { useApi } from "@/lib/use-api";

/** How far a project has got, read from what it really holds. */
export function useProgress(projectId: string) {
  const base = `/projects/${projectId}`;
  const docs = useApi<Doc[]>(`${base}/documents`);
  const indexes = useApi<Index[]>(`${base}/indexes`);
  const sets = useApi<Dataset[]>(`${base}/datasets`);
  const runs = useApi<EvalSummary[]>(`${base}/evaluations`);

  const [a, b, c, d] = [docs.reload, indexes.reload, sets.reload, runs.reload];
  useEffect(() => {
    const refresh = () => (a(), b(), c(), d());
    window.addEventListener("ragsmith:changed", refresh);
    return () => window.removeEventListener("ragsmith:changed", refresh);
  }, [a, b, c, d]);

  const building = indexes.data?.some((i) => i.status === "building");
  useEffect(() => {
    if (!building) return;
    const timer = setInterval(b, 1500);
    return () => clearInterval(timer);
  }, [building, b]);

  if (!docs.data || !indexes.data || !sets.data || !runs.data) return undefined;
  return [
    { label: "Add documents", page: "Documents", done: docs.data.length > 0 },
    { label: "Build an index", page: "Documents", done: indexes.data.some((i) => i.status === "ready") },
    { label: "Add questions", page: "Test", done: sets.data.length > 0 },
    { label: "Run a test", page: "Test", done: runs.data.length > 0 },
  ] as const;
}
