"use client";

import Link from "next/link";
import { useState } from "react";
import { LoadError, Loading } from "@/components/states";
import { post, type Project } from "@/lib/api";
import { useApi } from "@/lib/use-api";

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
    <div className="mx-auto flex min-h-full max-w-2xl flex-col px-6 py-10">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Projects</h1>
        {!adding && (
          <button onClick={() => setAdding(true)} className="btn">
            New project
          </button>
        )}
      </div>

      {adding && (
        <form onSubmit={create} className="mb-6 flex flex-wrap gap-2">
          <input name="name" required autoFocus maxLength={120} aria-label="Project name" placeholder="Project name" className="field min-w-48 flex-1" />
          <button disabled={saving} className="btn">
            {saving ? "Creating…" : "Create"}
          </button>
          <button type="button" onClick={() => setAdding(false)} className="btn-quiet">
            Cancel
          </button>
          <p aria-live="polite" className="w-full text-bad">
            {problem}
          </p>
        </form>
      )}

      {error ? (
        <LoadError message={error} retry={reload} />
      ) : !projects ? (
        <Loading what="projects" />
      ) : projects.length === 0 ? (
        <p className="text-muted">No projects yet. Create one to get started.</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {projects.map((project) => (
            <li key={project.id}>
              <Link href={`/projects/${project.id}`} className="block px-2 py-4 hover:bg-panel">
                <span className="block font-semibold">{project.name}</span>
                {project.description && <span className="block text-muted">{project.description}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Link href="/how-it-works" className="link mt-auto self-start pt-10">
        How it works
      </Link>
    </div>
  );
}
