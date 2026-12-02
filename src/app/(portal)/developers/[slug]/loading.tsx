/** Shown at once on navigation while the developer profile and its properties load on the server. */
export default function DeveloperLoading() {
  return (
    <div className="wrap py-10" role="status" aria-busy="true">
      <span className="sr-only">Loading developer profile…</span>
      <div className="motion-safe:animate-pulse">
        <div className="h-3 w-32 rounded bg-mist" />
        <div className="mt-4 h-9 w-2/3 max-w-[520px] rounded bg-mist" />
        <div className="mt-4 h-4 w-full max-w-[640px] rounded bg-mist" />
        <div className="mt-2 h-4 w-5/6 max-w-[560px] rounded bg-mist" />
        <div className="mt-6 flex gap-8">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2">
              <div className="h-3 w-20 rounded bg-mist" />
              <div className="h-7 w-16 rounded bg-mist" />
            </div>
          ))}
        </div>
        <div className="mt-10 h-7 w-56 rounded bg-mist" />
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-32 rounded-lg bg-mist" />
          ))}
        </div>
      </div>
    </div>
  );
}
