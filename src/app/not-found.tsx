import Link from "next/link";
import { BookCheck, ArrowLeft } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6">
      <div className="surface-card anim-fade-up max-w-md w-full p-8 text-center space-y-5">
        <span
          className="w-11 h-11 rounded-xs inline-flex items-center justify-center mx-auto"
          style={{
            backgroundColor: "var(--sage-light)",
            color: "var(--sage)",
            border: "1px solid var(--paper-ruled)",
          }}
        >
          <BookCheck className="w-5 h-5" />
        </span>

        <div className="space-y-2">
          <div
            className="font-mono-code text-[11px] uppercase tracking-widest"
            style={{ color: "var(--sage)" }}
          >
            Page Not Found
          </div>
          <h1 className="font-serif-editorial text-2xl font-semibold">
            This Page Could Not Be Found
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
            The link you followed may have moved or is temporarily unavailable.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <Link href="/" className="btn-ink">
            <ArrowLeft className="w-4 h-4" /> Return to Study Hub
          </Link>
        </div>
      </div>
    </div>
  );
}
