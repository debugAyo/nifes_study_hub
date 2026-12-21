"use client";

import React, { useState } from "react";
import { Upload, PlusCircle } from "lucide-react";
import { useScholarProfile } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";

export default function ContributePage() {
  const { profile, isAdmin } = useScholarProfile();
  const { showToast } = useToast();
  const [tab, setTab] = useState<"question" | "material">("question");

  // Question form state
  const [qLevel, setQLevel] = useState(profile?.level || "100");
  const [qCourse, setQCourse] = useState("");
  const [qCode, setQCode] = useState("");
  const [qYear, setQYear] = useState("");
  const [qTopic, setQTopic] = useState("");
  const [qType, setQType] = useState<"Theory" | "Calculation" | "Essay" | "MCQ">("MCQ");
  const [qText, setQText] = useState("");
  const [qAnswer, setQAnswer] = useState("");
  const [optA, setOptA] = useState("");
  const [optB, setOptB] = useState("");
  const [optC, setOptC] = useState("");
  const [optD, setOptD] = useState("");
  const [correct, setCorrect] = useState("A");
  const [submittingQ, setSubmittingQ] = useState(false);

  // Material form state
  const [mLevel, setMLevel] = useState(profile?.level || "100");
  const [mCourse, setMCourse] = useState("");
  const [mCode, setMCode] = useState("");
  const [mTitle, setMTitle] = useState("");
  const [mType, setMType] = useState("Past Question PDF");
  const [mFile, setMFile] = useState<File | null>(null);
  const [uploadingM, setUploadingM] = useState(false);

  const submitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingQ(true);
    try {
      const answerPayload =
        qType === "MCQ"
          ? JSON.stringify({ correct, options: { A: optA, B: optB, C: optC, D: optD } })
          : qAnswer;

      const res = await fetch("/api/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          level: qLevel,
          course: qCourse,
          code: qCode,
          year: qYear,
          topic: qTopic,
          type: qType,
          question: qText,
          answer: answerPayload,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        showToast(
          "success",
          isAdmin ? "Question published immediately!" : "Question submitted for Admin moderation!"
        );
        setQText("");
        setQAnswer("");
        setOptA("");
        setOptB("");
        setOptC("");
        setOptD("");
      } else {
        showToast("error", json.error || "Failed to save question.");
      }
    } finally {
      setSubmittingQ(false);
    }
  };

  const submitMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mFile) {
      showToast("error", "Please attach a file.");
      return;
    }
    setUploadingM(true);
    try {
      const fd = new FormData();
      fd.append("file", mFile);
      fd.append("level", mLevel);
      fd.append("course", mCourse);
      fd.append("code", mCode);
      fd.append("title", mTitle);
      fd.append("type", mType);

      const res = await fetch("/api/materials", { method: "POST", body: fd });
      const json = await res.json();
      if (res.ok) {
        showToast(
          "success",
          isAdmin ? "Material uploaded to R2 & published!" : "Material uploaded & queued for Admin approval!"
        );
        setMTitle("");
        setMFile(null);
      } else {
        showToast("error", json.error || "Upload failed.");
      }
    } finally {
      setUploadingM(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-serif-editorial text-3xl font-semibold">Contribute to the Archive</h1>
        <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
          Share past questions and lecture materials with fellow NIFES scholars.
        </p>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("question")}
          className={tab === "question" ? "btn-ink" : "btn-outline"}
        >
          <PlusCircle className="w-4 h-4" /> Add Past Question
        </button>
        <button
          type="button"
          onClick={() => setTab("material")}
          className={tab === "material" ? "btn-ink" : "btn-outline"}
        >
          <Upload className="w-4 h-4" /> Upload Course Material (R2)
        </button>
      </div>

      {tab === "question" ? (
        <form onSubmit={submitQuestion} className="surface-card p-6 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label">Level *</label>
              <select className="field-input" value={qLevel} onChange={(e) => setQLevel(e.target.value)} required>
                {["100", "200", "300", "400", "500"].map((l) => (
                  <option key={l} value={l}>{l} Level</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Question Type</label>
              <select className="field-input" value={qType} onChange={(e) => setQType(e.target.value as typeof qType)}>
                <option value="MCQ">MCQ</option>
                <option value="Theory">Theory</option>
                <option value="Calculation">Calculation</option>
                <option value="Essay">Essay</option>
              </select>
            </div>
            <div>
              <label className="field-label">Course Name *</label>
              <input className="field-input" required placeholder="e.g. Engineering Mathematics" value={qCourse} onChange={(e) => setQCourse(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Course Code</label>
              <input className="field-input" placeholder="e.g. MTH 101" value={qCode} onChange={(e) => setQCode(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Year</label>
              <input className="field-input" placeholder="e.g. 2024" value={qYear} onChange={(e) => setQYear(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Topic</label>
              <input className="field-input" placeholder="e.g. Differentiation" value={qTopic} onChange={(e) => setQTopic(e.target.value)} />
            </div>
          </div>

          <div>
            <label className="field-label">Question Prompt *</label>
            <textarea className="field-input min-h-24" required placeholder="Type or paste the question…" value={qText} onChange={(e) => setQText(e.target.value)} />
          </div>

          {qType === "MCQ" ? (
            <div className="surface-inset p-4 space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <input className="field-input" required placeholder="Option A" value={optA} onChange={(e) => setOptA(e.target.value)} />
                <input className="field-input" required placeholder="Option B" value={optB} onChange={(e) => setOptB(e.target.value)} />
                <input className="field-input" required placeholder="Option C" value={optC} onChange={(e) => setOptC(e.target.value)} />
                <input className="field-input" required placeholder="Option D" value={optD} onChange={(e) => setOptD(e.target.value)} />
              </div>
              <div>
                <label className="field-label">Correct Option</label>
                <select className="field-input w-40" value={correct} onChange={(e) => setCorrect(e.target.value)}>
                  <option value="A">A</option>
                  <option value="B">B</option>
                  <option value="C">C</option>
                  <option value="D">D</option>
                </select>
              </div>
            </div>
          ) : (
            <div>
              <label className="field-label">Answer / Worked Solution</label>
              <textarea className="field-input min-h-24" placeholder="Provide step-by-step solution…" value={qAnswer} onChange={(e) => setQAnswer(e.target.value)} />
            </div>
          )}

          <button type="submit" disabled={submittingQ} className="btn-ink">
            {submittingQ ? "Saving…" : "Save Question"}
          </button>
        </form>
      ) : (
        <form onSubmit={submitMaterial} className="surface-card p-6 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label">Level *</label>
              <select className="field-input" value={mLevel} onChange={(e) => setMLevel(e.target.value)} required>
                {["100", "200", "300", "400", "500"].map((l) => (
                  <option key={l} value={l}>{l} Level</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Material Type</label>
              <select className="field-input" value={mType} onChange={(e) => setMType(e.target.value)}>
                <option value="Past Question PDF">Past Question PDF</option>
                <option value="Lecture Note">Lecture Note</option>
                <option value="Textbook">Textbook</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="field-label">Course *</label>
              <input className="field-input" required placeholder="e.g. Fluid Mechanics" value={mCourse} onChange={(e) => setMCourse(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Course Code</label>
              <input className="field-input" placeholder="e.g. MEE 201" value={mCode} onChange={(e) => setMCode(e.target.value)} />
            </div>
          </div>

          <div>
            <label className="field-label">Material Title *</label>
            <input className="field-input" required placeholder="e.g. MEE 201 Complete Lecture Notes" value={mTitle} onChange={(e) => setMTitle(e.target.value)} />
          </div>

          <div>
            <label className="field-label">File * (PDF, PNG, JPG, DOC, PPT — Max 10MB)</label>
            <input
              type="file"
              className="field-input"
              accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.ppt,.pptx,.txt"
              onChange={(e) => setMFile(e.target.files?.[0] || null)}
              required
            />
          </div>

          <button type="submit" disabled={uploadingM} className="btn-ink">
            {uploadingM ? "Uploading to R2…" : "Upload Material"}
          </button>
        </form>
      )}
    </div>
  );
}
