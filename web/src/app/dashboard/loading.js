export default function DashboardLoading() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="h-8 w-40 animate-pulse rounded-lg bg-slate-200" />
      <div className="h-11 w-full animate-pulse rounded-xl bg-slate-200" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white p-5" />
        ))}
      </div>
    </div>
  );
}
