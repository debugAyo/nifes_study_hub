import Link from "next/link";
import { BookCheck, ArrowLeft } from "lucide-react";
import { DevFooter } from "@/components/DevFooter";

export const metadata = {
  title: "Privacy Policy — NIFES Study Hub",
  description: "Privacy Policy for NIFES Study Hub (FUT Minna Academic Archive & CBT Simulator).",
};

export default function PrivacyPolicyPage() {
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
              Legal &amp; Data Protection
            </div>
            <h1 className="font-serif-editorial text-3xl font-semibold">Privacy Policy</h1>
            <p className="text-xs mt-1 font-mono-code" style={{ color: "var(--ink-muted)" }}>
              Last updated: December 2026 · NIFES FUT Minna Study Hub
            </p>
          </div>

          <section className="space-y-2 text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
            <h2 className="font-serif-editorial text-lg font-semibold" style={{ color: "var(--ink)" }}>
              1. Information We Collect
            </h2>
            <p>
              When you create an account on NIFES Study Hub (via email/password or Google Sign-In), we collect only the
              information needed to provide your academic workspace: your name, email address, profile avatar, academic
              level (100L–500L), optional department, bookmarked questions, CBT quiz history, and any past questions or
              study materials you voluntarily contribute.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
            <h2 className="font-serif-editorial text-lg font-semibold" style={{ color: "var(--ink)" }}>
              2. How We Use Your Information
            </h2>
            <p>
              We use your data strictly to authenticate your account, tailor past questions and course materials to your
              registered academic level, record your practice test scores, and moderate student-submitted academic
              resources. We never sell, rent, or share your personal data with third-party advertisers.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
            <h2 className="font-serif-editorial text-lg font-semibold" style={{ color: "var(--ink)" }}>
              3. Infrastructure &amp; Security
            </h2>
            <p>
              Authentication is protected with encrypted session tokens, academic records are stored over encrypted
              TLS database connections, and uploaded study files are hosted in encrypted cloud storage. Sessions
              automatically expire after inactivity to protect shared devices.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
            <h2 className="font-serif-editorial text-lg font-semibold" style={{ color: "var(--ink)" }}>
              4. Your Rights &amp; Account Deletion
            </h2>
            <p>
              You may update your profile details or permanently delete your account at any time from{" "}
              <strong>My Profile → Manage / Delete Account</strong>. For privacy questions, contact the NIFES FUT Minna
              Academic Unit via{" "}
              <a href="mailto:support@nifesfutminna.com.ng" className="underline" style={{ color: "var(--sage)" }}>
                support@nifesfutminna.com.ng
              </a>
              .
            </p>
          </section>
        </div>

        <DevFooter />
      </main>
    </div>
  );
}
