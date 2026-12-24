import { Fragment } from "react";

const WORDS = ["Find", "where", "your", "RAG", "app", "fails."];

/** Words rise into place, a light passes over them, and "fails" is underlined while a test fails. */
export function Headline({ failing }: { failing: boolean }) {
  return (
    <h1
      aria-label={WORDS.join(" ")}
      className="max-w-xl text-[clamp(2.75rem,min(10vh,5.6vw),5.5rem)] leading-[1.04] font-bold tracking-tighter text-balance"
    >
      {WORDS.map((word, i) => (
        <Fragment key={word}>
          <span aria-hidden="true" className="mask">
            <span className="rise" style={{ animationDelay: `${120 + i * 90}ms` }}>
              <span className="sheen" style={{ animationDelay: `${1300 + i * 110}ms` }}>
                {word}
              </span>
              {word === "fails." && (
                <span className={`absolute inset-x-0 bottom-[0.02em] h-[0.07em] origin-left bg-bad transition-transform duration-700 ${failing ? "scale-x-100" : "scale-x-0"}`} />
              )}
            </span>
          </span>{" "}
        </Fragment>
      ))}
    </h1>
  );
}
