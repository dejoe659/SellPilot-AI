"use client";

import { AlertTriangle } from "lucide-react";

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card mx-auto mt-16 max-w-md p-8 text-center">
      <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
      <h2 className="mt-3 text-lg font-semibold text-navy-950">Something went wrong</h2>
      <p className="mt-1 text-sm text-navy-500">We hit an unexpected problem loading this page.</p>
      <button onClick={reset} className="btn-primary mt-5">
        Try again
      </button>
    </div>
  );
}
