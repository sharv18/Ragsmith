"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, type Project } from "@/lib/api";

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(
    () =>
      api<Project[]>("/projects").then(
        (data) => {
          setProjects(data);
          setLoadError("");
        },
        (error: Error) => setLoadError(error.message),
      ),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setSaving(true);
    setSaveError("");
    setSaved("");
    try {
      const project = await api<Project>("/projects", {
        method: "POST",
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      form.reset();
      setSaved(`Created ${project.name}`);
      await load();
    } catch (error) {
      setSaveError((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-full flex-col lg:flex-row">
      <section aria-labelledby="heading" className="min-w-0 flex-1">
        <h1 id="heading" className="border-b border-line px-5 py-3 text-base font-semibold">
          Projects
        </h1>
        {loadError ? (
          <div role="alert" className="px-5 py-4">
            <p className="text-bad">{loadError}</p>
            <button onClick={load} className="mt-2 underline">
              Retry
            </button>
          </div>
        ) : projects === null ? (
          <p role="status" className="px-5 py-4 text-muted">
            Loading projects…
          </p>
        ) : projects.length === 0 ? (
          <p className="px-5 py-4 text-muted">No projects yet. Create one to get started.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="border-b border-line text-xs text-muted">
                <tr>
                  <th className="px-5 py-2 font-medium">Name</th>
                  <th className="px-5 py-2 font-medium">Description</th>
                  <th className="px-5 py-2 font-medium">Created</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((project) => (
                  <tr key={project.id} className="border-b border-line hover:bg-panel">
                    <td className="px-5 py-2 font-medium">
                      <Link href={`/projects/${project.id}`} className="underline-offset-2 hover:underline">
                        {project.name}
                      </Link>
                    </td>
                    <td className="px-5 py-2 text-muted">{project.description || "—"}</td>
                    <td className="px-5 py-2 font-mono text-xs whitespace-nowrap">
                      {new Date(project.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <form onSubmit={create} className="space-y-3 border-t border-line bg-panel p-5 lg:w-80 lg:border-t-0 lg:border-l">
        <h2 className="font-semibold">New project</h2>
        <label className="block">
          <span className="label">Name</span>
          <input name="name" required maxLength={120} className="field" />
        </label>
        <label className="block">
          <span className="label">Description (optional)</span>
          <textarea name="description" rows={3} maxLength={2000} className="field" />
        </label>
        <button disabled={saving} className="btn">
          {saving ? "Creating…" : "Create project"}
        </button>
        <p aria-live="polite" className={saveError ? "text-bad" : "text-ok"}>
          {saveError || saved}
        </p>
      </form>
    </div>
  );
}
