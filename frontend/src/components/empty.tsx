import { Art, type ArtName } from "@/components/art";

/** A screen with nothing in it yet: what it is for and the one thing to do next. */
export function Empty({ art, title, text, children }: { art: ArtName; title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 overflow-auto bg-panel p-6">
      <div className="enter m-auto w-full max-w-xl rounded-xl border border-line bg-canvas px-8 py-12 text-center">
        <Art name={art} className="mx-auto h-24" />
        <h2 className="mt-6 text-2xl font-semibold tracking-tight">{title}</h2>
        <p className="mx-auto mt-2 max-w-md text-base leading-relaxed text-muted">{text}</p>
        {children && <div className="mt-6 flex flex-col items-center gap-3">{children}</div>}
      </div>
    </div>
  );
}
