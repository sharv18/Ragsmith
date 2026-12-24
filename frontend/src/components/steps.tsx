import { useProgress } from "@/lib/use-progress";

export function Steps({ projectId, go }: { projectId: string; go: (page: "Documents" | "Test") => void }) {
  const steps = useProgress(projectId);
  if (!steps) return null;
  const next = steps.findIndex((s) => !s.done);

  return (
    <ol aria-label="Progress" className="flex shrink-0 gap-2 overflow-x-auto border-b border-line px-4 py-3">
      {steps.map((step, i) => (
        <li key={step.label} className="min-w-32 flex-1">
          <button onClick={() => go(step.page)} className="group block w-full text-left">
            <span className={`block h-1 rounded-full transition-colors duration-500 ${step.done ? "bg-accent" : i === next ? "bg-muted" : "bg-line"}`} />
            <span className={`mt-1.5 block text-xs whitespace-nowrap group-hover:underline ${step.done || i === next ? "font-semibold" : "text-muted"}`}>
              {step.label}
              <span className="sr-only">{step.done ? ", done" : ", not done"}</span>
              {step.done && <span aria-hidden="true"> ✓</span>}
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}
