"use client";

import Link from "next/link";
import { useState } from "react";
import { Headline } from "@/components/headline";
import { Logo } from "@/components/logo";
import { Machine, useLoop } from "@/components/machine";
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
  const frame = useLoop([0, 1, 2, 3, 4]);
  const active = [0, 0, 1, 2, 3][frame];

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
    <div className="flex min-h-full flex-col lg:h-full lg:flex-row">
      <section className="flex flex-col justify-between gap-8 bg-ink p-8 text-white lg:w-[46%] lg:overflow-auto lg:px-12">
        <Logo />
        <Headline failing={frame === 3} />
        <ol className="max-w-lg">
          {FLOW.map(([name, text], i) => (
            <li key={name} className={`enter relative flex gap-4 border-t px-2 py-2.5 transition-colors duration-500 ${i === active ? "border-white/20 bg-white/10" : "border-white/20"}`} style={{ animationDelay: `${i * 70}ms` }}>
              <span className="w-4 text-white/50 tabular-nums">{i + 1}</span>
              <span className="w-20 font-bold">{name}</span>
              <span className="flex-1 text-white/70">{text}</span>
              {i === active && <span key={frame} className="fill absolute inset-x-0 -top-px h-0.5 bg-white" />}
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-1 flex-col p-8 lg:overflow-auto lg:px-12">
        <h2 className="text-3xl font-bold tracking-tight">Projects</h2>

        <form onSubmit={create} className="mt-5 flex gap-2">
          <input name="name" required maxLength={120} aria-label="New project name" placeholder="Name a new project" className="field py-3 text-base" />
          <button disabled={saving} className="btn shrink-0 px-6">
            {saving ? "Creating…" : "Create"}
          </button>
        </form>
        <p aria-live="polite" className="text-bad">
          {problem}
        </p>

        <div className="mt-2 shrink-0">
          {error ? (
            <LoadError message={error} retry={reload} />
          ) : !projects ? (
            <Loading what="projects" />
          ) : projects.length === 0 ? (
            <p className="text-muted">Name a project above to begin.</p>
          ) : (
            <ul className="border-t border-ink">
              {projects.map((project) => (
                <li key={project.id} className="enter border-b border-line">
                  <Row project={project} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <Machine frame={frame} className="mt-8 min-h-56 flex-1" />

        <Link href="/how-it-works" className="link mt-6 self-start">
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
    <Link href={`/projects/${project.id}`} className="group flex items-center gap-4 px-3 py-4 transition-colors duration-200 hover:bg-ink hover:text-white">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xl font-bold tracking-tight">{project.name}</span>
        <span className="text-muted group-hover:text-white/70">{!steps ? "…" : next ? `Next: ${next.label.toLowerCase()}` : "Tested"}</span>
      </span>
      <span className="text-xs tabular-nums">{steps && `${steps.filter((s) => s.done).length} of 4`}</span>
      <span className="flex gap-1" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-7 w-1.5 ${steps?.[i].done ? "bg-ink group-hover:bg-white" : "bg-line group-hover:bg-white/25"}`} />
        ))}
      </span>
      <span aria-hidden="true" className="text-xl transition-transform group-hover:translate-x-1">
        ›
      </span>
    </Link>
  );
}
