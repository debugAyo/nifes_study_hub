"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Copy } from "lucide-react";

type CiteStyle = "IEEE" | "APA";

export default function LabHelperPage() {
  const [tab, setTab] = useState<"stats" | "citation">("stats");

  // Lab Error & Statistics State
  const [readingsRaw, setReadingsRaw] = useState("9.78, 9.84, 9.75, 9.82, 9.79");
  const [acceptedRaw, setAcceptedRaw] = useState("9.81");

  const stats = useMemo(() => {
    const nums = readingsRaw
      .split(/[\s,;]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n));
    if (nums.length === 0) return null;
    const n = nums.length;
    const mean = nums.reduce((a, b) => a + b, 0) / n;
    const variance =
      n > 1 ? nums.reduce((s, x) => s + Math.pow(x - mean, 2), 0) / (n - 1) : 0;
    const stdDev = Math.sqrt(variance);
    const stdErr = stdDev / Math.sqrt(n);
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const accepted = Number(acceptedRaw);
    const hasAccepted = acceptedRaw.trim() !== "" && Number.isFinite(accepted) && accepted !== 0;
    const pctError = hasAccepted ? (Math.abs(mean - accepted) / Math.abs(accepted)) * 100 : null;
    return { n, mean, stdDev, stdErr, min, max, pctError };
  }, [readingsRaw, acceptedRaw]);

  // Citation Formatter State
  const [citeStyle, setCiteStyle] = useState<CiteStyle>("IEEE");
  const [author, setAuthor] = useState("D. Halliday, R. Resnick, and J. Walker");
  const [year, setYear] = useState("2018");
  const [title, setTitle] = useState("Fundamentals of Physics");
  const [source, setSource] = useState("Wiley");
  const [editionOrVol, setEditionOrVol] = useState("11th ed.");
  const [copied, setCopied] = useState(false);

  const formattedCitation = useMemo(() => {
    const a = author.trim() || "Author";
    const y = year.trim() || "n.d.";
    const t = title.trim() || "Title";
    const s = source.trim() || "Publisher";
    const ed = editionOrVol.trim();

    if (citeStyle === "IEEE") {
      return `${a}, "${t}," ${ed ? `${ed}, ` : ""}${s}, ${y}.`;
    }
    return `${a} (${y}). ${t}${ed ? ` (${ed})` : ""}. ${s}.`;
  }, [citeStyle, author, year, title, source, editionOrVol]);

  const copyCitation = async () => {
    try {
      await navigator.clipboard.writeText(formattedCitation);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <Link
          href="/app/tools"
          className="inline-flex items-center gap-1 font-mono-code text-[11px] uppercase tracking-wider mb-2 hover:underline"
          style={{ color: "var(--ink-muted)" }}
        >
          <ArrowLeft className="w-3 h-3" /> All Tools
        </Link>
        <h1 className="font-serif-editorial text-3xl font-semibold">
          Lab Report & Citation Helper
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
          Quick error analysis for practical courses (PHY 107, CHM 107) and clean
          IEEE / APA 7th reference formatting for reports and projects.
        </p>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("stats")}
          className={tab === "stats" ? "btn-ink text-xs" : "btn-outline text-xs"}
        >
          Error & Statistics Calculator
        </button>
        <button
          type="button"
          onClick={() => setTab("citation")}
          className={tab === "citation" ? "btn-ink text-xs" : "btn-outline text-xs"}
        >
          Citation Formatter (IEEE / APA)
        </button>
      </div>

      {tab === "stats" && (
        <div className="space-y-4">
          <div className="surface-card p-5 space-y-4">
            <div>
              <label className="field-label">
                Repeated Lab Readings (comma, space, or newline separated)
              </label>
              <textarea
                className="field-input font-mono-code min-h-[100px]"
                value={readingsRaw}
                onChange={(e) => setReadingsRaw(e.target.value)}
                placeholder="e.g. 9.78, 9.84, 9.75, 9.82, 9.79"
              />
            </div>
            <div className="max-w-xs">
              <label className="field-label">Accepted / Theoretical Value (Optional)</label>
              <input
                type="number"
                step="any"
                className="field-input font-mono-code"
                value={acceptedRaw}
                onChange={(e) => setAcceptedRaw(e.target.value)}
                placeholder="e.g. 9.81"
              />
            </div>
          </div>

          {stats && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                { label: "Sample Count (n)", value: String(stats.n) },
                { label: "Mean Value", value: stats.mean.toFixed(4) },
                { label: "Sample Std. Dev.", value: stats.stdDev.toFixed(4) },
                { label: "Standard Error", value: stats.stdErr.toFixed(4) },
                { label: "Range (Min - Max)", value: `${stats.min} - ${stats.max}` },
                {
                  label: "Percentage Error",
                  value:
                    stats.pctError === null ? "--" : `${stats.pctError.toFixed(2)}%`,
                },
              ].map((card) => (
                <div key={card.label} className="surface-card p-4">
                  <div
                    className="font-mono-code text-[10px] uppercase tracking-wider"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    {card.label}
                  </div>
                  <div
                    className="font-mono-code text-xl font-bold mt-1"
                    style={{ color: "var(--sage)" }}
                  >
                    {card.value}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "citation" && (
        <div className="surface-card p-6 space-y-4">
          <div className="flex gap-2">
            {(["IEEE", "APA"] as CiteStyle[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setCiteStyle(st)}
                className="px-3 py-1 rounded-xs font-mono-code text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: citeStyle === st ? "var(--ink)" : "var(--paper)",
                  color: citeStyle === st ? "var(--paper)" : "var(--ink-soft)",
                  border: "1px solid var(--paper-ruled)",
                }}
              >
                {st === "APA" ? "APA 7th" : "IEEE"}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="field-label">Author(s)</label>
              <input
                className="field-input"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="field-label">Book / Paper / Note Title</label>
              <input
                className="field-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Publisher / Journal</label>
              <input
                className="field-input"
                value={source}
                onChange={(e) => setSource(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="field-label">Year</label>
                <input
                  className="field-input font-mono-code"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Edition / Vol.</label>
                <input
                  className="field-input"
                  value={editionOrVol}
                  onChange={(e) => setEditionOrVol(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="surface-inset p-4 space-y-3">
            <div
              className="font-mono-code text-[10px] uppercase tracking-wider"
              style={{ color: "var(--ink-muted)" }}
            >
              Formatted Reference ({citeStyle === "APA" ? "APA 7th" : "IEEE"})
            </div>
            <div className="text-sm leading-relaxed">{formattedCitation}</div>
            <button type="button" onClick={copyCitation} className="btn-outline text-xs">
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied" : "Copy Reference"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
