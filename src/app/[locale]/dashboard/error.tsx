"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/states/error-state";

// Errors in a dashboard page render here, inside the app shell, so the
// navigation stays usable. retry() re-fetches and re-renders the segment.
export default function DashboardError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return <ErrorState onRetry={retry} />;
}
