export default function DashboardLoading() {
  return (
    <div className="mx-auto max-w-7xl animate-pulse space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="h-8 w-56 rounded-lg bg-navy-100/70" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-32 rounded-2xl bg-navy-100/60" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="h-96 rounded-2xl bg-navy-100/60 lg:col-span-2" />
        <div className="h-96 rounded-2xl bg-navy-100/60" />
      </div>
    </div>
  );
}
