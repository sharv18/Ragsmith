"use client";

import Link from "next/link";
import { useState } from "react";
import { Ask } from "@/components/ask";
import { Connect } from "@/components/connect";
import { Documents } from "@/components/documents";
import { Evaluate } from "@/components/evaluate";
import { HowItWorks } from "@/components/how-it-works";
import { Improve } from "@/components/improve";
import { LoadError, Loading } from "@/components/states";
import type { Project } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const PAGES = ["Documents", "Ask", "Test", "Improve", "Connect app", "How it works"] as const;

export function ProjectView({ projectId }: { projectId: string }) {
  const { data: project, error, reload } = useApi<Project>(`/projects/${projectId}`);
  const [page, setPage] = useState<(typeof PAGES)[number]>("Documents");
  const [selected, setSelected] = useState("");

  if (error) return <LoadError message={error} retry={reload} />;
  if (!project) return <Loading what="project" />;
  const run = { projectId, selected, setSelected };

  return (
    <div className="flex h-full flex-col md:flex-row">
      <div className="shrink-0 bg-ink text-white md:flex md:w-52 md:flex-col">
        <div className="px-5 pt-4 md:pb-4">
          <Link href="/" className="text-xs text-white/60 hover:text-white">
            All projects
          </Link>
          <h1 className="truncate text-base font-semibold" title={project.name}>
            {project.name}
          </h1>
        </div>
        <nav aria-label="Project" className="flex gap-1 overflow-x-auto p-2 md:flex-1 md:flex-col">
          {PAGES.map((name) => (
            <button
              key={name}
              onClick={() => setPage(name)}
              aria-current={page === name ? "page" : undefined}
              className={`nav ${name === "Connect app" ? "md:mt-auto" : ""}`}
            >
              {name}
            </button>
          ))}
        </nav>
      </div>
      <div key={page} className="enter flex min-h-0 min-w-0 flex-1 flex-col">
        {page === "Documents" && <Documents projectId={projectId} />}
        {page === "Ask" && <Ask projectId={projectId} />}
        {page === "Test" && <Evaluate {...run} />}
        {page === "Improve" && <Improve {...run} />}
        {page === "Connect app" && <Connect projectId={projectId} />}
        {page === "How it works" && (
          <div className="min-h-0 flex-1 overflow-auto">
            <HowItWorks />
          </div>
        )}
      </div>
    </div>
  );
}
