"use client";

import Link from "next/link";
import { useState } from "react";
import { Ask } from "@/components/ask";
import { Connect } from "@/components/connect";
import { Documents } from "@/components/documents";
import { Evaluate } from "@/components/evaluate";
import { HowItWorks } from "@/components/how-it-works";
import { Improve } from "@/components/improve";
import { Steps } from "@/components/steps";
import { LoadError, Loading } from "@/components/states";
import type { Project } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const PAGES = ["Documents", "Ask", "Test", "Improve", "Connect app", "How it works"] as const;

const ICONS: Record<(typeof PAGES)[number], string> = {
  Documents: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  Ask: "M4 5h16v11H9l-5 4zM8 9h8M8 12h5",
  Test: "M9 4h6v3H9zM7 5H5v16h14V5h-2M8.5 13.5l2.5 2.5 4.5-5",
  Improve: "M4 19h16M6 15l4-4 3 3 6-7M15 7h4v4",
  "Connect app": "M8 7l-5 5 5 5M16 7l5 5-5 5",
  "How it works": "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5v.5",
};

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
              className={`nav flex items-center gap-2.5 ${name === "Connect app" ? "md:mt-auto" : ""}`}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0 fill-none stroke-current" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d={ICONS[name]} />
              </svg>
              {name}
            </button>
          ))}
        </nav>
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {page !== "How it works" && page !== "Connect app" && <Steps projectId={projectId} go={setPage} />}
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
