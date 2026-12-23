"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { RefreshCw, LayoutDashboard } from "lucide-react";

export default function WorkspaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[workspace-error]", error);
  }, [error]);

  return (
    <div className="py-14 flex items-center justify-center">
      <div className="surface-card anim-fade-up max-w-md w-full p-8 text-center space-y-4">
        <div
          className="font-mono-code text-[11px] uppercase tracking-widest"
          style={{ color: "var(--amber)" }}
        >
          Temporary Interruption
        </div>
        <h1 className="font-serif-editorial text-2xl font-semibold">
          We Are Working on It
        </h1>
        <p className="text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
          This section ran into a temporary issue. Click below to reload it or return to your
          dashboard.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <button type="button" onClick={() => reset()} className="btn-ink text-xs">
            <RefreshCw className="w-3.5 h-3.5" /> Try Again
          </button>
          <Link href="/app" className="btn-outline text-xs">
            <LayoutDashboard className="w-3.5 h-3.5" /> Back to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
