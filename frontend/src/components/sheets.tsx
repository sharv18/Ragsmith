const SHEETS = [
  ["PDF", "-rotate-6 -translate-x-3 group-hover:-rotate-12 group-hover:-translate-x-10"],
  ["TXT", "z-10 -translate-y-2 group-hover:-translate-y-5"],
  ["MD", "rotate-6 translate-x-3 group-hover:rotate-12 group-hover:translate-x-10"],
];

/** The three kinds of file that can be added. They drift, and fan out when something is over them. */
export function Sheets({ open }: { open: boolean }) {
  return (
    <div aria-hidden="true" className={`drift flex justify-center ${open ? "scale-110" : ""} transition-transform duration-300`}>
      {SHEETS.map(([kind, place]) => (
        <span
          key={kind}
          className={`-mx-3 flex h-28 w-20 flex-col justify-between rounded-lg border border-line bg-canvas p-2.5 text-ink shadow-lg shadow-black/10 transition-all duration-500 ${place}`}
        >
          <span className="space-y-1.5">
            <span className="block h-1 w-10/12 rounded-full bg-line" />
            <span className="block h-1 w-full rounded-full bg-line" />
            <span className="block h-1 w-7/12 rounded-full bg-line" />
            <span className="block h-1 w-9/12 rounded-full bg-line" />
          </span>
          <span className="self-start rounded bg-ink px-1.5 py-0.5 text-[11px] font-bold text-white">{kind}</span>
        </span>
      ))}
    </div>
  );
}
