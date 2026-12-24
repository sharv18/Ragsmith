"use client";

import { useState } from "react";
import { Ask } from "@/components/ask";
import { Connect } from "@/components/connect";
import { Documents } from "@/components/documents";
import { Evaluate } from "@/components/evaluate";
import { HowItWorks } from "@/components/how-it-works";
import { Improve } from "@/components/improve";
import { Logo } from "@/components/logo";
import { LoadError, Loading } from "@/components/states";
import type { Project } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { useProgress } from "@/lib/use-progress";

const PAGES = ["Documents", "Ask", "Test", "Improve", "Connect app", "How it works"] as const;

const ABOUT: Partial<Record<(typeof PAGES)[number], string>> = {
  Documents: "The files your RAG answers from.",
  Ask: "Try a question and read the passages behind the answer.",
  Test: "Find which questions fail, and why.",
  Improve: "Try other retrieval settings on the same questions.",
  "Connect app": "Send answers from a RAG you already have.",
};

export function ProjectView({ projectId }: { projectId: string }) {
  const { data: project, error, reload } = useApi<Project>(`/projects/${projectId}`);
  const steps = useProgress(projectId);
  const [page, setPage] = useState<(typeof PAGES)[number]>("Documents");
  const [selected, setSelected] = useState("");

  if (error) return <LoadError message={error} retry={reload} />;
  if (!project) return <Loading what="project" />;
  const run = { projectId, selected, setSelected };
  const done: Partial<Record<(typeof PAGES)[number], boolean>> = { Documents: steps?.[1].done, Test: steps?.[3].done };

  return (
    <div className="flex h-full flex-col md:flex-row">
      <div className="shrink-0 border-b border-line bg-panel md:flex md:w-56 md:flex-col md:border-r md:border-b-0">
        <div className="px-5 pt-5">
          <Logo />
          <p className="mt-6 truncate font-bold md:pb-1" title={project.name}>
            {project.name}
          </p>
        </div>
        <nav aria-label="Project" className="flex gap-1 overflow-x-auto p-3 md:flex-1 md:flex-col">
          {PAGES.map((name) => (
            <button
              key={name}
              onClick={() => setPage(name)}
              aria-current={page === name ? "page" : undefined}
              className={`nav flex items-center justify-between gap-2 ${name === "Connect app" ? "md:mt-auto" : ""}`}
            >
              {name}
              {done[name] && (
                <span aria-label="done" className="text-xs">
                  ✓
                </span>
              )}
            </button>
          ))}
        </nav>
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {ABOUT[page] && (
          <header className="shrink-0 border-b border-line px-6 py-5 md:px-8">
            <h1 className="text-3xl font-bold tracking-tight">{page}</h1>
            <p className="text-muted">{ABOUT[page]}</p>
          </header>
        )}
        <div key={page} className="enter flex min-h-0 flex-1 flex-col">
          {page === "Documents" && <Documents projectId={projectId} />}
          {page === "Ask" && <Ask projectId={projectId} go={() => setPage("Documents")} />}
          {page === "Test" && <Evaluate {...run} />}
          {page === "Improve" && <Improve {...run} go={() => setPage("Test")} />}
          {page === "Connect app" && <Connect projectId={projectId} />}
          {page === "How it works" && (
            <div className="min-h-0 flex-1 overflow-auto">
              <HowItWorks />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
