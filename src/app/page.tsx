import Link from "next/link";
import { BookCheck, Clock, Calculator, ShieldCheck, ArrowRight } from "lucide-react";
import { ThemePickerDropdown } from "@/components/ThemeProvider";
import { DevFooter } from "@/components/DevFooter";
import { HeroVisual } from "@/components/home/HeroVisual";
import { Reveal } from "@/components/home/Reveal";

export default function HomePage() {
  const isPrelaunch =
    (process.env.NEXT_PUBLIC_PRELAUNCH_MODE ?? "true").toLowerCase() !== "false";

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header
        className="sticky top-0 z-30 backdrop-blur-sm"
        style={{
          backgroundColor: "color-mix(in srgb, var(--paper) 92%, transparent)",
          borderBottom: "1px solid var(--paper-ruled)",
        }}
      >
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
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
            <span className="font-bold text-base tracking-tight">
              NIFES{" "}
              <span className="font-serif-editorial italic font-normal" style={{ color: "var(--sage)" }}>
                Study Hub
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <ThemePickerDropdown />
            {isPrelaunch ? (
              <Link href="/register" className="btn-ink">
                Pre-Register
              </Link>
            ) : (
              <>
                <Link href="/sign-in" className="btn-outline">
                  Sign In
                </Link>
                <Link href="/sign-up" className="btn-ink">
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-6 py-14 md:py-22">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            <div className="lg:col-span-7">
              <span
                className="anim-fade-up font-mono-code text-xs uppercase tracking-widest px-2.5 py-1 rounded-xs inline-flex items-center gap-2 mb-5"
                style={{
                  backgroundColor: "var(--sage-light)",
                  color: "var(--sage)",
                  border: "1px solid var(--paper-ruled)",
                  animationDelay: "0ms",
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full anim-pulse-dot"
                  style={{ backgroundColor: "var(--sage)" }}
                />
                NIFES FUTMinna · Study Hub
              </span>

              <h1
                className="anim-fade-up font-serif-editorial text-4xl md:text-6xl font-semibold leading-tight tracking-tight mb-5"
                style={{ animationDelay: "100ms" }}
              >
                Master Every Semester with Verified{" "}
                <span className="text-shimmer">Past Questions</span> &amp; Timed{" "}
                <span className="text-shimmer">CBT Practice</span>.
              </h1>

              <p
                className="anim-fade-up text-base md:text-lg leading-relaxed mb-8 max-w-2xl"
                style={{ color: "var(--ink-soft)", animationDelay: "200ms" }}
              >
                Past questions, CBT practice and course notes for every FUTMinna student, across all levels and
                departments — organised in one calm, focused place.
              </p>

              <div
                className="anim-fade-up flex flex-wrap gap-3"
                style={{ animationDelay: "300ms" }}
              >
                {isPrelaunch ? (
                  <Link href="/register" className="btn-ink px-6 py-3 text-base">
                    Pre-Register for Launch <ArrowRight className="w-4 h-4" />
                  </Link>
                ) : (
                  <>
                    <Link href="/app" className="btn-ink px-6 py-3 text-base">
                      Open Study Hub <ArrowRight className="w-4 h-4" />
                    </Link>
                    <Link href="/sign-up" className="btn-outline px-6 py-3 text-base">
                      Create Free Account
                    </Link>
                  </>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 anim-fade-up" style={{ animationDelay: "250ms" }}>
              <HeroVisual />
            </div>
          </div>

          {/* 3 Pillars */}
          <div className="grid md:grid-cols-3 gap-5 mt-16">
            <Reveal delay={0}>
              <div className="surface-card hover-lift p-6 h-full">
                <div
                  className="w-9 h-9 rounded-xs inline-flex items-center justify-center mb-4"
                  style={{ backgroundColor: "var(--sage-light)", color: "var(--sage)" }}
                >
                  <BookCheck className="w-4 h-4" />
                </div>
                <div className="font-mono-code text-[11px] uppercase tracking-wider mb-1" style={{ color: "var(--ink-muted)" }}>
                  01 / Verified Archive
                </div>
                <h2 className="font-serif-editorial text-xl font-semibold mb-2">Past Questions &amp; Notes</h2>
                <p className="text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                  Real past exam papers and course notes for your department, checked by NIFES academic executives
                  before they go live.
                </p>
              </div>
            </Reveal>

            <Reveal delay={120}>
              <div className="surface-card hover-lift p-6 h-full">
                <div
                  className="w-9 h-9 rounded-xs inline-flex items-center justify-center mb-4"
                  style={{ backgroundColor: "var(--amber-light)", color: "var(--amber)" }}
                >
                  <Clock className="w-4 h-4" />
                </div>
                <div className="font-mono-code text-[11px] uppercase tracking-wider mb-1" style={{ color: "var(--ink-muted)" }}>
                  02 / Exam Simulation
                </div>
                <h2 className="font-serif-editorial text-xl font-semibold mb-2">CBT Practice</h2>
                <p className="text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                  Sit mock exams that feel like the real FUTMinna CBT — timed, scored instantly, with a retry mode for
                  the questions you missed.
                </p>
              </div>
            </Reveal>

            <Reveal delay={240}>
              <div className="surface-card hover-lift p-6 h-full">
                <div
                  className="w-9 h-9 rounded-xs inline-flex items-center justify-center mb-4"
                  style={{ backgroundColor: "var(--sage-light)", color: "var(--sage)" }}
                >
                  <Calculator className="w-4 h-4" />
                </div>
                <div className="font-mono-code text-[11px] uppercase tracking-wider mb-1" style={{ color: "var(--ink-muted)" }}>
                  03 / Study Tools
                </div>
                <h2 className="font-serif-editorial text-xl font-semibold mb-2">Everything Else You Need to Study</h2>
                <p className="text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                  Track your CGPA, solve quick calculations, and stay focused with timed study sessions — all without
                  leaving the page.
                </p>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Testimonials */}
        <section
          className="py-14"
          style={{
            borderTop: "1px solid var(--paper-ruled)",
            borderBottom: "1px solid var(--paper-ruled)",
            backgroundColor: "var(--paper-bright)",
          }}
        >
          <div className="max-w-6xl mx-auto px-6">
            <Reveal>
              <div className="font-mono-code text-xs uppercase tracking-widest mb-2" style={{ color: "var(--sage)" }}>
                Fellowship Experiences
              </div>
              <h2 className="font-serif-editorial text-3xl font-semibold mb-8">Tested &amp; Trusted by Scholars</h2>
            </Reveal>
            <div className="grid md:grid-cols-2 gap-6">
              <Reveal delay={80}>
                <blockquote className="surface-inset p-6 h-full">
                  <p className="text-sm leading-relaxed italic mb-4" style={{ color: "var(--ink-soft)" }}>
                    “Practicing with the timed CBT simulator transformed how I approached MTH 201. Learning to pace
                    myself under pressure helped me achieve an &apos;A&apos; grade in the semester finals.”
                  </p>
                  <div className="font-semibold text-sm">Emmanuel O.</div>
                  <div className="font-mono-code text-xs" style={{ color: "var(--ink-muted)" }}>
                    Mechanical Engineering · SIPET
                  </div>
                </blockquote>
              </Reveal>

              <Reveal delay={180}>
                <blockquote className="surface-inset p-6 h-full">
                  <p className="text-sm leading-relaxed italic mb-4" style={{ color: "var(--ink-soft)" }}>
                    “The step-by-step solutions for PHY 101 broke down complex vectors far better than standard lecture
                    slides. My mock scores steadily climbed into the top 5% of my level.”
                  </p>
                  <div className="font-semibold text-sm">Blessing A.</div>
                  <div className="font-mono-code text-xs" style={{ color: "var(--ink-muted)" }}>
                    Computer Science · SICT
                  </div>
                </blockquote>
              </Reveal>
            </div>
          </div>
        </section>

        {/* Bottom callout */}
        <section className="max-w-6xl mx-auto px-6 py-12">
          <Reveal>
            <div className="surface-card p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="flex items-start gap-4">
                <ShieldCheck className="w-7 h-7 shrink-0 mt-1" style={{ color: "var(--sage)" }} />
                <div>
                  <h3 className="font-serif-editorial text-2xl font-semibold mb-1">
                    {isPrelaunch
                      ? "Get Notified the Moment Study Hub Goes Live"
                      : "Ready to Begin Your Study Session?"}
                  </h3>
                  <p className="text-sm" style={{ color: "var(--ink-soft)" }}>
                    {isPrelaunch
                      ? "Pre-register your academic level and department to confirm your email and join our official WhatsApp community."
                      : "Sign in with Email or Google to unlock your personal dashboard, CBT tests and study tools."}
                  </p>
                </div>
              </div>
              {isPrelaunch ? (
                <Link href="/register" className="btn-sage shrink-0">
                  Pre-Register Now
                </Link>
              ) : (
                <Link href="/sign-up" className="btn-sage shrink-0">
                  Create Free Account
                </Link>
              )}
            </div>
          </Reveal>

          <DevFooter />
        </section>
      </main>
    </div>
  );
}
