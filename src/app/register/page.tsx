"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BookCheck, CheckCircle2, Mail, MessageCircle, ArrowLeft } from "lucide-react";
import { ThemePickerDropdown } from "@/components/ThemeProvider";
import { DevFooter } from "@/components/DevFooter";

const LEVELS = ["100", "200", "300", "400", "500"];
const FALLBACK_WHATSAPP_URL =
  process.env.NEXT_PUBLIC_WHATSAPP_GROUP_URL ||
  "https://chat.whatsapp.com/C0s5SDIl0se3k46gAuvT5k?s=cl&p=a&iam=2";

interface SubmittedState {
  fullName: string;
  email: string;
  level: string;
  department: string;
  alreadyVerified: boolean;
  emailSent: boolean;
  whatsappUrl: string;
}

export default function PrelaunchRegisterPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [level, setLevel] = useState("100");
  const [department, setDepartment] = useState("");
  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedState | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          level,
          department,
          whatsappPhone,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not complete registration. Please check your details.");
        return;
      }

      setSubmitted({
        fullName: json.registration?.fullName || fullName,
        email: json.registration?.email || email,
        level: json.registration?.level || level,
        department: json.registration?.department || department,
        alreadyVerified: Boolean(json.alreadyVerified),
        emailSent: Boolean(json.emailSent),
        whatsappUrl: json.whatsappUrl || FALLBACK_WHATSAPP_URL,
      });
    } catch {
      setError("Network error while submitting. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header
        className="sticky top-0 z-30 backdrop-blur-sm"
        style={{
          backgroundColor: "color-mix(in srgb, var(--paper) 92%, transparent)",
          borderBottom: "1px solid var(--paper-ruled)",
        }}
      >
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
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

          <div className="flex items-center gap-2.5">
            <ThemePickerDropdown />
            <Link href="/sign-in" className="btn-outline text-xs">
              Admin Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-lg space-y-5">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-mono-code"
            style={{ color: "var(--ink-muted)" }}
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
          </Link>

          {submitted ? (
            <div className="surface-card p-7 md:p-8 space-y-5">
              <div className="flex items-start gap-3">
                <span
                  className="w-10 h-10 rounded-xs inline-flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: "var(--sage-light)",
                    color: "var(--sage)",
                  }}
                >
                  {submitted.alreadyVerified ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : (
                    <Mail className="w-5 h-5" />
                  )}
                </span>
                <div>
                  <span
                    className="font-mono-code text-[11px] uppercase tracking-wider"
                    style={{ color: "var(--sage)" }}
                  >
                    {submitted.alreadyVerified ? "Registration Confirmed" : "Almost Done"}
                  </span>
                  <h1 className="font-serif-editorial text-2xl font-semibold mt-0.5">
                    {submitted.alreadyVerified
                      ? `You're already registered, ${submitted.fullName.split(" ")[0]}!`
                      : "Check your email to confirm"}
                  </h1>
                </div>
              </div>

              <div
                className="surface-inset p-4 text-sm space-y-1.5"
                style={{ color: "var(--ink-soft)" }}
              >
                <div>
                  <strong>Email:</strong> {submitted.email}
                </div>
                <div>
                  <strong>Level &amp; Department:</strong> {submitted.level} Level · {submitted.department}
                </div>
              </div>

              {submitted.alreadyVerified ? (
                <p className="text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                  Your spot for launch updates is already verified. Join the Study Hub WhatsApp group
                  below so you do not miss when materials and CBT tests go live.
                </p>
              ) : submitted.emailSent ? (
                <p className="text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                  We sent a confirmation link to <strong>{submitted.email}</strong>. Click that link
                  to verify your email and receive your welcome pack &amp; WhatsApp invite. (Check your
                  Spam/Promotions folder if you do not see it within a minute.)
                </p>
              ) : (
                <p className="text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                  Your pre-registration is saved! Join our Study Hub WhatsApp group below right now to
                  get notified the moment we open public access.
                </p>
              )}

              <div className="pt-1 flex flex-col sm:flex-row gap-3">
                <a
                  href={submitted.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-sage flex-1 justify-center py-2.5"
                >
                  <MessageCircle className="w-4 h-4" />
                  Join Study Hub WhatsApp Group
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(null);
                    setFullName("");
                    setEmail("");
                    setDepartment("");
                    setWhatsappPhone("");
                  }}
                  className="btn-outline"
                >
                  Register Another
                </button>
              </div>
            </div>
          ) : (
            <div className="surface-card p-7 md:p-8 space-y-6">
              <div>
                <span
                  className="font-mono-code text-[11px] uppercase tracking-widest px-2 py-0.5 rounded-xs inline-block mb-3"
                  style={{
                    backgroundColor: "var(--sage-light)",
                    color: "var(--sage)",
                    border: "1px solid var(--paper-ruled)",
                  }}
                >
                  Pre-Launch Registration · FUT Minna
                </span>
                <h1 className="font-serif-editorial text-3xl font-semibold leading-tight">
                  Reserve Your NIFES Study Hub Spot
                </h1>
                <p className="text-sm mt-2 leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                  We are organizing verified past questions, timed CBT practice, and PDF lecture notes
                  by level. Register your details below for launch updates and our WhatsApp study community.
                </p>
              </div>

              {error && (
                <div
                  className="p-3 rounded-xs text-xs font-medium"
                  style={{
                    backgroundColor: "var(--red-light)",
                    color: "var(--red)",
                    border: "1px solid var(--red)",
                  }}
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="field-label" htmlFor="regName">
                    Full Name
                  </label>
                  <input
                    id="regName"
                    type="text"
                    required
                    className="field-input"
                    placeholder="e.g. Ayodeji Olajide"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="regEmail">
                    Email Address
                  </label>
                  <input
                    id="regEmail"
                    type="email"
                    required
                    className="field-input"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="field-label" htmlFor="regLevel">
                      Academic Level
                    </label>
                    <select
                      id="regLevel"
                      className="field-input"
                      value={level}
                      onChange={(e) => setLevel(e.target.value)}
                    >
                      {LEVELS.map((l) => (
                        <option key={l} value={l}>
                          {l} Level
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="field-label" htmlFor="regDept">
                      Department
                    </label>
                    <input
                      id="regDept"
                      type="text"
                      required
                      className="field-input"
                      placeholder="e.g. Mechanical Engineering"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label className="field-label" htmlFor="regPhone">
                    WhatsApp Phone Number <span style={{ color: "var(--ink-muted)" }}>(Optional)</span>
                  </label>
                  <input
                    id="regPhone"
                    type="tel"
                    className="field-input"
                    placeholder="e.g. 0801 234 5678"
                    value={whatsappPhone}
                    onChange={(e) => setWhatsappPhone(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-ink w-full justify-center py-2.5"
                >
                  {submitting ? "Submitting…" : "Register & Confirm Email"}
                </button>
              </form>
            </div>
          )}
        </div>
      </main>

      <DevFooter compact />
    </div>
  );
}
