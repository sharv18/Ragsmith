"use client";

import Link from "next/link";
import { useState } from "react";
import { ApiKeys } from "@/components/api-keys";
import { Runs } from "@/components/runs";
import { LoadError, Loading } from "@/components/states";
import type { Project } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const TABS = ["Query runs", "API keys"] as const;

export function ProjectView({ projectId }: { projectId: string }) {
  const { data: project, error, reload } = useApi<Project>(`/projects/${projectId}`);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Query runs");

  if (error) return <LoadError message={error} retry={reload} />;
  if (!project) return <Loading what="project" />;

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 pt-3">
        <h1 className="pb-3 text-base font-semibold">
          <Link href="/" className="font-normal text-muted hover:underline">
            Projects
          </Link>{" "}
          / {project.name}
        </h1>
        <div className="flex gap-4">
          {TABS.map((name) => (
            <button
              key={name}
              onClick={() => setTab(name)}
              aria-pressed={tab === name}
              className="border-b-2 border-transparent pb-3 text-muted aria-pressed:border-accent aria-pressed:text-ink"
            >
              {name}
            </button>
          ))}
        </div>
      </header>
      {tab === "Query runs" ? <Runs projectId={projectId} /> : <ApiKeys projectId={projectId} />}
    </div>
  );
}
