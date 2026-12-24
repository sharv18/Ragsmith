import Link from "next/link";

/** Three bars with the middle one failing: what a test run looks like. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`inline-flex items-center gap-2 text-lg font-bold tracking-tight ${className}`}>
      <span aria-hidden="true" className="flex gap-[3px]">
        <span className="h-4 w-1 bg-current" />
        <span className="h-4 w-1 bg-bad" />
        <span className="h-4 w-1 bg-current" />
      </span>
      Ragsmith
    </Link>
  );
}
