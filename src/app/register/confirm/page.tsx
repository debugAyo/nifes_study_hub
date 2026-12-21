"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BookCheck, CheckCircle2, AlertTriangle, MessageCircle } from "lucide-react";
import { ThemePickerDropdown } from "@/components/ThemeProvider";
import { DevFooter } from "@/components/DevFooter";

interface VerifiedDetails {
  fullName: string;
  email: string;
  level: string;
  department: string;
}

function ConfirmContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [details, setDetails] = useState<VerifiedDetails | null>(null);
  const [whatsappUrl, setWhatsappUrl] = useState(
    process.env.NEXT_PUBLIC_WHATSAPP_GROUP_URL ||
      "https://chat.whatsapp.com/C0s5SDIl0se3k46gAuvT5k?s=cl&p=a&iam=2"
  );

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setErrorMsg("Missing confirmation token in this link.");
      return;
    }

    let cancelled = false;
    fetch(`/api/waitlist/confirm?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) {
          setStatus("error");
          setErrorMsg(json.error || "Could not verify this confirmation link.");
          return;
        }
        setDetails(json.registration || null);
        if (json.whatsappUrl) setWhatsappUrl(json.whatsappUrl);
        setStatus("success");
      })
      .catch(() => {
        if (cancelled) return;
        setStatus("error");
        setErrorMsg("Network error while confirming your email.");
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  if (status === "loading") {
    return (
      <div className="surface-card p-8 text-center space-y-2 max-w-md w-full">
        <h1 className="font-serif-editorial text-2xl font-semibold">Confirming Your Email…</h1>
        <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
          Please wait a moment while we verify your registration.
        </p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="surface-card p-8 text-center space-y-4 max-w-md w-full">
        <AlertTriangle className="w-9 h-9 mx-auto" style={{ color: "var(--red)" }} />
        <h1 className="font-serif-editorial text-2xl font-semibold">Verification Failed</h1>
        <p className="text-sm" style={{ color: "var(--ink-soft)" }}>
          {errorMsg}
        </p>
        <Link href="/register" className="btn-ink inline-flex justify-center">
          Return to Registration
        </Link>
      </div>
    );
  }

  return (
    <div className="surface-card p-7 md:p-8 space-y-6 max-w-lg w-full">
      <div className="flex items-start gap-3">
        <span
          className="w-10 h-10 rounded-xs inline-flex items-center justify-center shrink-0"
          style={{
            backgroundColor: "var(--sage-light)",
            color: "var(--sage)",
          }}
        >
          <CheckCircle2 className="w-5 h-5" />
        </span>
        <div>
          <span
            className="font-mono-code text-[11px] uppercase tracking-wider"
            style={{ color: "var(--sage)" }}
          >
            Welcome to NIFES Study Hub
          </span>
          <h1 className="font-serif-editorial text-2xl md:text-3xl font-semibold mt-0.5">
            Email Confirmed!
          </h1>
        </div>
      </div>

      {details && (
        <div className="surface-inset p-4 text-sm space-y-1" style={{ color: "var(--ink-soft)" }}>
          <div>
            <strong>Scholar:</strong> {details.fullName}
          </div>
          <div>
            <strong>Email:</strong> {details.email}
          </div>
          <div>
            <strong>Level &amp; Department:</strong> {details.level} Level · {details.department}
          </div>
        </div>
      )}

      <div
        className="p-5 rounded-xs space-y-3"
        style={{
          backgroundColor: "var(--sage-light)",
          border: "1px solid var(--sage)",
        }}
      >
        <h2 className="font-serif-editorial text-lg font-semibold">
          Join the Study Hub WhatsApp Group
        </h2>
        <p className="text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
          Get instant notifications when public access opens, share course updates with your peers,
          and stay connected with NIFES FUTMinna academics.
        </p>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-sage w-full justify-center py-2.5"
        >
          <MessageCircle className="w-4 h-4" />
          Join NIFES Study Hub WhatsApp Group
        </a>
      </div>

      <div className="text-center">
        <Link href="/" className="btn-outline text-xs">
          Return to Homepage
        </Link>
      </div>
    </div>
  );
}

export default function RegisterConfirmPage() {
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
          <ThemePickerDropdown />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <Suspense
          fallback={
            <div className="surface-card p-8 text-center max-w-md w-full">
              <div className="font-serif-editorial text-lg font-semibold">Loading…</div>
            </div>
          }
        >
          <ConfirmContent />
        </Suspense>
      </main>

      <DevFooter compact />
    </div>
  );
}
