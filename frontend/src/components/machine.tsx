import { useEffect, useState } from "react";

/** What happens to your text, shown with blank passages: whole, cut, retrieved, one wrong, fixed. */
const CAPTIONS = [
  "A document goes in",
  "It is cut into passages",
  "A question pulls the closest ones",
  "A test catches the wrong one",
  "Another setting is tried to fix it",
];
const FOUND = [9, 20, 27];
const WRONG = 20;
const BETTER = 14;

/** Steps through `frames` in a loop. Holds still for people who prefer reduced motion. */
export function useLoop(frames: number[], ms = 2200) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setTick((t) => t + 1), ms);
    return () => clearInterval(timer);
  }, [ms]);
  return frames[tick % frames.length];
}

export function Machine({ frame, className = "" }: { frame: number; className?: string }) {
  const tone = (i: number) => {
    if (frame === 3 && i === WRONG) return "bg-bad text-white";
    if (frame === 4 && i === BETTER) return "bg-ink text-white";
    if (frame >= 2 && FOUND.includes(i) && !(frame === 4 && i === WRONG)) return "bg-ink text-white";
    return "bg-line/60 text-muted";
  };

  return (
    <figure className={`flex min-h-0 flex-col ${className}`}>
      <div aria-hidden="true" className={`relative grid min-h-0 flex-1 grid-cols-8 grid-rows-4 overflow-hidden transition-[gap] duration-700 ${frame ? "gap-1.5" : "gap-0"}`}>
        {Array.from({ length: 32 }, (_, i) => (
          <span
            key={i}
            style={{ transitionDelay: `${(i % 8) * 40}ms` }}
            className={`flex flex-col justify-center gap-1 px-2 transition-all duration-500 ${frame ? "rounded-sm" : ""} ${tone(i)}`}
          >
            <span className="h-0.5 rounded-full bg-current opacity-50" style={{ width: `${60 + ((i * 37) % 40)}%` }} />
            <span className="h-0.5 rounded-full bg-current opacity-50" style={{ width: `${35 + ((i * 53) % 55)}%` }} />
          </span>
        ))}
        {frame === 2 && <span key={frame} className="sweep absolute inset-y-0 w-0.5 bg-ink" />}
      </div>
      <figcaption key={frame} className="enter mt-3 font-bold">
        {CAPTIONS[frame]}
      </figcaption>
    </figure>
  );
}
