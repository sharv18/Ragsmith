"use client";

import Link from "next/link";
import { useState } from "react";
import { Logo } from "@/components/logo";
import { LoadError, Loading } from "@/components/states";
import { post, type Project } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { useProgress } from "@/lib/use-progress";

const FLOW = [
  ["Build", "Turn your files into a RAG."],
  ["Ask", "See the passages behind every answer."],
  ["Test", "Find the questions that fail."],
  ["Improve", "Try other settings without touching yours."],
];

export default function ProjectsPage() {
  const { data: projects, error, reload } = useApi<Project[]>("/projects");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setSaving(true);
    setProblem("");
    try {
      await post("/projects", Object.fromEntries(new FormData(form)));
      form.reset();
      reload();
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-full flex-col lg:flex-row">
      <section className="flex flex-col justify-between gap-12 bg-ink p-8 text-white md:p-12 lg:w-[46%]">
        <Logo />
        <h1 className="max-w-lg text-5xl leading-[1.02] font-bold tracking-tighter text-balance md:text-7xl">
          Find where your RAG app fails.
        </h1>
        <ol className="max-w-lg">
          {FLOW.map(([name, text], i) => (
            <li key={name} className="enter flex gap-4 border-t border-white/20 py-3" style={{ animationDelay: `${i * 70}ms` }}>
              <span className="w-4 text-white/50 tabular-nums">{i + 1}</span>
              <span className="w-20 font-bold">{name}</span>
              <span className="flex-1 text-white/70">{text}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-1 flex-col p-8 md:p-12">
        <h2 className="text-3xl font-bold tracking-tight">Projects</h2>

        <form onSubmit={create} className="mt-6 flex max-w-xl gap-2">
          <input name="name" required maxLength={120} aria-label="New project name" placeholder="Name a new project" className="field py-3 text-base" />
          <button disabled={saving} className="btn shrink-0 px-6">
            {saving ? "Creating…" : "Create"}
          </button>
        </form>
        <p aria-live="polite" className="mt-1 text-bad">
          {problem}
        </p>

        <div className="mt-6 max-w-xl">
          {error ? (
            <LoadError message={error} retry={reload} />
          ) : !projects ? (
            <Loading what="projects" />
          ) : projects.length === 0 ? (
            <p className="text-muted">Name a project above to begin.</p>
          ) : (
            <ul className="border-t border-ink">
              {projects.map((project) => (
                <li key={project.id} className="border-b border-line">
                  <Row project={project} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <Link href="/how-it-works" className="link mt-auto self-start pt-10">
          How it works
        </Link>
      </section>
    </div>
  );
}

function Row({ project }: { project: Project }) {
  const steps = useProgress(project.id);
  const next = steps?.find((s) => !s.done);

  return (
    <Link href={`/projects/${project.id}`} className="group flex items-center gap-4 py-4 transition-colors hover:bg-panel">
      <span className="min-w-0 flex-1 px-2">
        <span className="block truncate text-xl font-bold tracking-tight">{project.name}</span>
        <span className="text-muted">{!steps ? "…" : next ? `Next: ${next.label.toLowerCase()}` : "Tested"}</span>
      </span>
      <span className="flex gap-1" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-7 w-1.5 ${steps?.[i].done ? "bg-ink" : "bg-line"}`} />
        ))}
      </span>
      <span aria-hidden="true" className="pr-3 text-xl transition-transform group-hover:translate-x-1">
        ›
      </span>
    </Link>
  );
}
