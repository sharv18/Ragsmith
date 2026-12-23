"use client";

import { useState } from "react";
import { Connect } from "@/components/connect";
import { Evaluate } from "@/components/evaluate";
import { Runs } from "@/components/runs";
import { LoadError, Loading } from "@/components/states";
import { Workbench } from "@/components/workbench";
import type { Project } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const TABS = ["Workbench", "Evaluate", "History", "Connect your app"] as const;

export function ProjectView({ projectId }: { projectId: string }) {
  const { data: project, error, reload } = useApi<Project>(`/projects/${projectId}`);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Workbench");

  if (error) return <LoadError message={error} retry={reload} />;
  if (!project) return <Loading what="project" />;

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-line px-6 pt-4">
        <h1 className="pb-3 text-xl font-semibold">{project.name}</h1>
        <nav aria-label="Project" className="flex gap-6">
          {TABS.map((name) => (
            <button
              key={name}
              onClick={() => setTab(name)}
              aria-current={tab === name ? "page" : undefined}
              className="border-b-2 border-transparent pb-3 text-muted hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-ink"
            >
              {name}
            </button>
          ))}
        </nav>
      </div>
      {tab === "Workbench" && <Workbench projectId={projectId} />}
      {tab === "Evaluate" && <Evaluate projectId={projectId} />}
      {tab === "History" && <Runs projectId={projectId} />}
      {tab === "Connect your app" && <Connect projectId={projectId} />}
    </div>
  );
}
