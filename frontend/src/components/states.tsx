export function Loading({ what }: { what: string }) {
  return (
    <p role="status" className="px-5 py-4 text-muted">
      Loading {what}…
    </p>
  );
}

export function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div role="alert" className="px-5 py-4">
      <p className="text-bad">{message}</p>
      <button onClick={retry} className="mt-2 underline">
        Retry
      </button>
    </div>
  );
}
