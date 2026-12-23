"use client";

import React, { useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { Upload, PlusCircle, FileText, X, AlertCircle, CheckCircle2 } from "lucide-react";
import { useScholarProfile } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import { toFriendlyError } from "@/lib/friendly-error";
import {
  formatBytes,
  MAX_MATERIAL_FILE_BYTES,
  resolveMaterialContentType,
} from "@/lib/materials-validation";
import {
  uploadMaterialWithProgress,
  type UploadProgressState,
} from "@/lib/xhr-upload";

export default function ContributePage() {
  const { getToken } = useAuth();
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
  const [uploadProgress, setUploadProgress] = useState<UploadProgressState | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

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
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast(
          "success",
          isAdmin ? "Question published immediately." : "Question submitted for Admin moderation."
        );
        setQText("");
        setQAnswer("");
        setOptA("");
        setOptB("");
        setOptC("");
        setOptD("");
      } else {
        showToast("error", toFriendlyError(json.error, "Could not save question right now — we are working on it."));
      }
    } catch {
      showToast("error", "Something went wrong on our end — we are working on it.");
    } finally {
      setSubmittingQ(false);
    }
  };

  const clearSelectedFile = () => {
    setMFile(null);
    setUploadProgress(null);
    setUploadError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setUploadSuccessMsg(null);
    setUploadProgress(null);

    const chosen = e.target.files?.[0] || null;
    if (!chosen) {
      setMFile(null);
      return;
    }

    if (chosen.size <= 0) {
      const msg = "The selected file is empty. Please choose a valid document.";
      setUploadError(msg);
      showToast("error", msg);
      e.target.value = "";
      setMFile(null);
      return;
    }

    if (chosen.size > MAX_MATERIAL_FILE_BYTES) {
      const msg = `Selected file (${formatBytes(chosen.size)}) exceeds the 25 MB maximum size limit.`;
      setUploadError(msg);
      showToast("error", msg);
      e.target.value = "";
      setMFile(null);
      return;
    }

    if (!resolveMaterialContentType(chosen.name, chosen.type)) {
      const msg = "Unsupported file format. Please choose a PDF, PNG, JPG, DOC, DOCX, PPT, PPTX, or TXT file.";
      setUploadError(msg);
      showToast("error", msg);
      e.target.value = "";
      setMFile(null);
      return;
    }

    setMFile(chosen);
    if (!mTitle.trim()) {
      const suggested = chosen.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
      if (suggested) setMTitle(suggested);
    }
  };

  const cancelActiveUpload = () => {
    abortControllerRef.current?.abort();
  };

  const submitMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    setUploadSuccessMsg(null);

    if (!mFile) {
      const msg = "Please attach a file before uploading.";
      setUploadError(msg);
      showToast("error", msg);
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setUploadingM(true);

    try {
      const result = await uploadMaterialWithProgress({
        file: mFile,
        level: mLevel,
        course: mCourse,
        code: mCode,
        title: mTitle,
        type: mType,
        getAuthToken: () => getToken(),
        onProgress: (state) => setUploadProgress(state),
        signal: controller.signal,
      });

      if (result.ok) {
        const doneMsg = isAdmin
          ? `Uploaded "${mFile.name}" (${formatBytes(mFile.size)}) and published to the archive.`
          : `Uploaded "${mFile.name}" (${formatBytes(mFile.size)}) and queued for Admin approval.`;
        setUploadSuccessMsg(doneMsg);
        showToast("success", doneMsg);
        setMTitle("");
        setMFile(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      } else {
        const errMsg = result.error || "Upload could not be completed right now — we are working on it.";
        setUploadError(errMsg);
        setUploadProgress(null);
        showToast("error", errMsg);
      }
    } catch {
      const errMsg = "Something went wrong during upload — we are working on it.";
      setUploadError(errMsg);
      setUploadProgress(null);
      showToast("error", errMsg);
    } finally {
      abortControllerRef.current = null;
      setUploadingM(false);
    }
  };

  const fileExtBadge = mFile
    ? (mFile.name.split(".").pop() || "FILE").toUpperCase().slice(0, 5)
    : null;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-serif-editorial text-3xl font-semibold">Contribute to the Archive</h1>
        <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
          Share past questions and lecture materials with fellow NIFES scholars.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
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
          <Upload className="w-4 h-4" /> Upload Course Material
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
              <select
                className="field-input"
                value={mLevel}
                onChange={(e) => setMLevel(e.target.value)}
                disabled={uploadingM}
                required
              >
                {["100", "200", "300", "400", "500"].map((l) => (
                  <option key={l} value={l}>{l} Level</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Material Type</label>
              <select
                className="field-input"
                value={mType}
                onChange={(e) => setMType(e.target.value)}
                disabled={uploadingM}
              >
                <option value="Past Question PDF">Past Question PDF</option>
                <option value="Lecture Note">Lecture Note</option>
                <option value="Textbook">Textbook</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="field-label">Course *</label>
              <input
                className="field-input"
                required
                placeholder="e.g. Fluid Mechanics"
                value={mCourse}
                onChange={(e) => setMCourse(e.target.value)}
                disabled={uploadingM}
              />
            </div>
            <div>
              <label className="field-label">Course Code</label>
              <input
                className="field-input"
                placeholder="e.g. MEE 201"
                value={mCode}
                onChange={(e) => setMCode(e.target.value)}
                disabled={uploadingM}
              />
            </div>
          </div>

          <div>
            <label className="field-label">Material Title *</label>
            <input
              className="field-input"
              required
              placeholder="e.g. MEE 201 Complete Lecture Notes"
              value={mTitle}
              onChange={(e) => setMTitle(e.target.value)}
              disabled={uploadingM}
            />
          </div>

          <div className="space-y-2.5">
            <label className="field-label">File * (PDF, PNG, JPG, DOC, PPT — Max 25 MB)</label>
            <input
              ref={fileInputRef}
              type="file"
              className="field-input"
              accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.ppt,.pptx,.txt"
              onChange={handleFileChange}
              disabled={uploadingM}
              required={!mFile}
            />

            {mFile && (
              <div
                className="surface-inset p-3.5 flex items-center justify-between gap-3"
                style={{ border: "1px solid var(--paper-ruled)" }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-9 h-9 rounded-xs flex items-center justify-center shrink-0 font-mono-code text-[11px] font-semibold"
                    style={{
                      backgroundColor: "var(--sage-light)",
                      color: "var(--sage)",
                      border: "1px solid var(--paper-ruled)",
                    }}
                  >
                    {fileExtBadge || <FileText className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate" style={{ color: "var(--ink)" }}>
                      {mFile.name}
                    </div>
                    <div className="font-mono-code text-xs mt-0.5" style={{ color: "var(--ink-muted)" }}>
                      Selected size: {formatBytes(mFile.size)}
                    </div>
                  </div>
                </div>

                {!uploadingM && (
                  <button
                    type="button"
                    onClick={clearSelectedFile}
                    className="btn-outline text-xs py-1 px-2.5 shrink-0"
                    title="Remove selected file"
                  >
                    <X className="w-3.5 h-3.5" /> Remove
                  </button>
                )}
              </div>
            )}
          </div>

          {(uploadingM || (uploadProgress && uploadProgress.phase === "complete" && uploadSuccessMsg)) && uploadProgress && (
            <div
              className="surface-inset p-4 space-y-2.5"
              style={{ border: "1px solid var(--paper-ruled)" }}
              role="status"
              aria-live="polite"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium" style={{ color: "var(--ink)" }}>
                  {uploadProgress.statusLabel}
                </span>
                <span className="font-mono-code font-semibold" style={{ color: "var(--sage)" }}>
                  {uploadProgress.percentUploaded}% uploaded · {uploadProgress.percentRemaining}% remaining
                </span>
              </div>

              <div
                className="w-full h-2.5 rounded-xs overflow-hidden"
                style={{
                  backgroundColor: "var(--paper-deep)",
                  border: "1px solid var(--paper-ruled)",
                }}
              >
                <div
                  className="h-full transition-all duration-150 ease-out"
                  style={{
                    width: `${uploadProgress.percentUploaded}%`,
                    backgroundColor: "var(--sage)",
                  }}
                />
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-2 font-mono-code text-[11px]"
                style={{ color: "var(--ink-muted)" }}
              >
                <span>
                  {formatBytes(uploadProgress.uploadedBytes)} of {formatBytes(uploadProgress.totalBytes)}
                </span>
                <span>
                  {uploadProgress.percentRemaining === 0
                    ? "Completed"
                    : `${formatBytes(Math.max(0, uploadProgress.totalBytes - uploadProgress.uploadedBytes))} remaining`}
                </span>
              </div>
            </div>
          )}

          {uploadError && (
            <div
              className="p-3 rounded-xs text-xs flex items-start gap-2.5"
              style={{
                backgroundColor: "var(--red-light)",
                color: "var(--red)",
                border: "1px solid var(--red)",
              }}
              role="alert"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}

          {uploadSuccessMsg && !uploadingM && (
            <div
              className="p-3 rounded-xs text-xs flex items-start gap-2.5"
              style={{
                backgroundColor: "var(--sage-light)",
                color: "var(--sage)",
                border: "1px solid var(--sage)",
              }}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{uploadSuccessMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={uploadingM || !mFile} className="btn-ink">
              {uploadingM
                ? uploadProgress
                  ? `Uploading (${uploadProgress.percentUploaded}%)…`
                  : "Uploading…"
                : "Upload Material"}
            </button>

            {uploadingM && (
              <button type="button" onClick={cancelActiveUpload} className="btn-outline text-xs">
                Cancel Upload
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
