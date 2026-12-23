import Link from "next/link";

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col sm:flex-row">
      <nav aria-label="Main" className="shrink-0 border-b border-line bg-panel sm:w-48 sm:border-r sm:border-b-0">
        <div className="border-b border-line px-4 py-3 font-mono text-sm font-medium tracking-widest">
          RAG<span className="text-accent">SMITH</span>
        </div>
        <ul className="py-2">
          <li>
            <Link href="/" className="block border-l-2 border-accent px-4 py-1.5">
              Projects
            </Link>
          </li>
        </ul>
      </nav>
      <main className="min-w-0 flex-1 overflow-auto">{children}</main>
    </div>
  );
}
