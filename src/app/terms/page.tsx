import Link from "next/link";
import { BookCheck, ArrowLeft } from "lucide-react";
import { DevFooter } from "@/components/DevFooter";

export const metadata = {
  title: "Terms of Service — NIFES Study Hub",
  description: "Terms of Service for NIFES Study Hub (FUT Minna Academic Archive & CBT Simulator).",
};

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen flex flex-col">
      <header
        className="sticky top-0 z-30 h-16 px-6 flex items-center justify-between"
        style={{
          backgroundColor: "var(--paper-bright)",
          borderBottom: "1px solid var(--paper-ruled)",
        }}
      >
        <Link href="/" className="flex items-center gap-2.5">
          <span
            className="w-8 h-8 rounded-xs inline-flex items-center justify-center"
            style={{
              backgroundColor: "var(--sage-light)",
              color: "var(--sage)",
              border: "1px solid var(--paper-ruled)",
            }}
          >
            <BookCheck className="w-4 h-4" />
          </span>
          <span className="font-bold text-base">
            NIFES{" "}
            <span className="font-serif-editorial italic font-normal" style={{ color: "var(--sage)" }}>
              Study Hub
            </span>
          </span>
        </Link>
        <Link href="/" className="btn-outline text-xs py-1.5">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
        </Link>
      </header>

      <main className="flex-1 max-w-3xl mx-auto px-6 py-12 w-full">
        <div className="surface-card p-8 space-y-6">
          <div>
            <div className="font-mono-code text-xs uppercase tracking-wider mb-1" style={{ color: "var(--sage)" }}>
              Academic Usage Agreement
            </div>
            <h1 className="font-serif-editorial text-3xl font-semibold">Terms of Service</h1>
            <p className="text-xs mt-1 font-mono-code" style={{ color: "var(--ink-muted)" }}>
              Last updated: December 2026 · NIFES FUT Minna Study Hub
            </p>
          </div>

          <section className="space-y-2 text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
            <h2 className="font-serif-editorial text-lg font-semibold" style={{ color: "var(--ink)" }}>
              1. Purpose of the Platform
            </h2>
            <p>
              NIFES Study Hub is a free educational archive and exam preparation platform provided for students of the
              Federal University of Technology, Minna (FUT Minna) and the Nigeria Fellowship of Evangelical Students
              (NIFES). All resources are provided strictly for personal study and academic revision.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
            <h2 className="font-serif-editorial text-lg font-semibold" style={{ color: "var(--ink)" }}>
              2. Acceptable Use &amp; Contributions
            </h2>
            <p>
              Scholars may contribute past questions and course materials for peer benefit. All submissions are subject
              to moderation by fellowship academic administrators. Uploading copyrighted commercial textbooks without
              permission, offensive material, or attempting to bypass level access controls or rate limits is
              prohibited.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
            <h2 className="font-serif-editorial text-lg font-semibold" style={{ color: "var(--ink)" }}>
              3. Accounts &amp; Moderation
            </h2>
            <p>
              Each scholar is responsible for maintaining the security of their account and selecting their accurate
              academic level. Administrators reserve the right to approve, edit, or remove submitted content and
              suspend accounts that violate these terms.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
            <h2 className="font-serif-editorial text-lg font-semibold" style={{ color: "var(--ink)" }}>
              4. Disclaimer
            </h2>
            <p>
              Worked solutions, CBT practice tests, and CGPA projections are offered as study aids without warranty of
              exam outcomes. Always verify official course syllabi and results with your department.
            </p>
          </section>
        </div>

        <DevFooter />
      </main>
    </div>
  );
}
