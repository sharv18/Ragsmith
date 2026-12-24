"use client";

import Link from "next/link";
import { useState } from "react";
import { Art, type ArtName } from "@/components/art";
import { LoadError, Loading } from "@/components/states";
import { post, type Project } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { useProgress } from "@/lib/use-progress";

const FLOW: { art: ArtName; name: string; text: string }[] = [
  { art: "documents", name: "Build", text: "Turn your files into a RAG" },
  { art: "ask", name: "Ask", text: "See answers with their sources" },
  { art: "test", name: "Test", text: "Find the questions that fail" },
  { art: "improve", name: "Improve", text: "Try better settings safely" },
];

export default function ProjectsPage() {
  const { data: projects, error, reload } = useApi<Project[]>("/projects");
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setSaving(true);
    setProblem("");
    try {
      await post("/projects", Object.fromEntries(new FormData(form)));
      setAdding(false);
      reload();
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-full flex-col bg-panel">
      <div className="bg-ink px-6 pt-10 pb-12 text-white">
        <div className="mx-auto max-w-4xl">
          <h1 className="max-w-2xl text-4xl font-semibold tracking-tight">Find where your RAG app fails.</h1>
          <p className="mt-3 max-w-xl text-base text-white/70">
            Build a RAG from your documents, test it with real questions and see why answers go wrong.
          </p>
          <ol className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4">
            {FLOW.map((step, i) => (
              <li key={step.name} className="enter rounded-xl border border-white/15 p-4" style={{ animationDelay: `${i * 90}ms` }}>
                <Art name={step.art} className="h-16" />
                <p className="mt-3 text-base font-semibold">{step.name}</p>
                <p className="text-white/60">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="mx-auto w-full max-w-4xl flex-1 px-6 py-10">
        <h2 className="mb-4 text-lg font-semibold">Your projects</h2>
        {error ? (
          <LoadError message={error} retry={reload} />
        ) : !projects ? (
          <Loading what="projects" />
        ) : (
          <ul className="grid gap-4 md:grid-cols-3">
            {projects.map((project) => (
              <li key={project.id}>
                <ProjectCard project={project} />
              </li>
            ))}
            <li>
              {adding ? (
                <form onSubmit={create} className="enter h-full space-y-3 rounded-xl border border-line bg-canvas p-5">
                  <input name="name" required autoFocus maxLength={120} aria-label="Project name" placeholder="Project name" className="field" />
                  <div className="flex gap-2">
                    <button disabled={saving} className="btn">
                      {saving ? "Creating…" : "Create"}
                    </button>
                    <button type="button" onClick={() => setAdding(false)} className="btn-quiet">
                      Cancel
                    </button>
                  </div>
                  <p aria-live="polite" className="text-bad">
                    {problem}
                  </p>
                </form>
              ) : (
                <button
                  onClick={() => setAdding(true)}
                  className="flex h-full min-h-36 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-line font-semibold transition-colors hover:border-accent hover:bg-canvas"
                >
                  <span aria-hidden="true" className="text-3xl font-normal">
                    +
                  </span>
                  New project
                </button>
              )}
            </li>
          </ul>
        )}

        <Link href="/how-it-works" className="link mt-10 inline-block">
          How it works
        </Link>
      </div>
    </div>
  );
}

function ProjectCard({ project }: { project: Project }) {
  const steps = useProgress(project.id);
  const next = steps?.find((s) => !s.done);

  return (
    <Link
      href={`/projects/${project.id}`}
      className="flex h-full min-h-36 flex-col rounded-xl border border-line bg-canvas p-5 transition hover:-translate-y-0.5 hover:border-accent"
    >
      <span className="truncate text-lg font-semibold">{project.name}</span>
      <span className="text-xs text-muted">Created {new Date(project.created_at).toLocaleDateString()}</span>
      <span className="mt-auto pt-4">
        <span className="flex gap-1" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${steps?.[i].done ? "bg-accent" : "bg-line"}`} />
          ))}
        </span>
        <span className="mt-2 block text-muted">{!steps ? "…" : next ? `Next: ${next.label.toLowerCase()}` : "Tested"}</span>
      </span>
    </Link>
  );
}
