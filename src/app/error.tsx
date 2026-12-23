"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { RefreshCw, BookCheck } from "lucide-react";

export default function GlobalRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app-error]", error);
  }, [error]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6">
      <div className="surface-card anim-fade-up max-w-md w-full p-8 text-center space-y-5">
        <span
          className="w-11 h-11 rounded-xs inline-flex items-center justify-center mx-auto"
          style={{
            backgroundColor: "var(--amber-light)",
            color: "var(--amber)",
            border: "1px solid var(--paper-ruled)",
          }}
        >
          <BookCheck className="w-5 h-5" />
        </span>

        <div className="space-y-2">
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
            Something unexpected happened while loading this page. Your study records are safe — try
            reloading below or return to the homepage.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
          <button type="button" onClick={() => reset()} className="btn-ink w-full sm:w-auto justify-center">
            <RefreshCw className="w-4 h-4" /> Try Again
          </button>
          <Link href="/" className="btn-outline w-full sm:w-auto justify-center">
            Return Home
          </Link>
        </div>
      </div>
    </div>
  );
}
