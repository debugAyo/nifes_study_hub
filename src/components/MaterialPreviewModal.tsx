"use client";

import React, { useEffect } from "react";
import { Download, ExternalLink, FileText, X } from "lucide-react";
import { formatBytes } from "@/lib/materials-validation";

export interface PreviewableMaterial {
  id: number;
  level: string;
  course: string;
  code?: string | null;
  title: string;
  type: string;
  fileName?: string | null;
  fileSize?: number | null;
  contentType?: string | null;
  status?: string | null;
  userId?: string | null;
  createdAt?: string | null;
}

export function getMaterialViewUrl(id: number): string {
  return `/api/materials/${id}/file`;
}

export function getMaterialDownloadUrl(id: number): string {
  return `/api/materials/${id}/file?download=1`;
}

export function getMaterialFormatBadge(item: PreviewableMaterial): string {
  const fromName = item.fileName?.split(".").pop()?.trim().toUpperCase();
  if (fromName && fromName.length <= 5) return fromName;
  const ct = (item.contentType || "").toLowerCase();
  if (ct.includes("pdf")) return "PDF";
  if (ct.includes("png")) return "PNG";
  if (ct.includes("jpeg") || ct.includes("jpg")) return "JPG";
  if (ct.includes("word")) return "DOC";
  if (ct.includes("presentation") || ct.includes("powerpoint")) return "PPT";
  if (ct.includes("text")) return "TXT";
  return "FILE";
}

export function MaterialPreviewModal({
  material,
  onClose,
}: {
  material: PreviewableMaterial | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!material) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [material, onClose]);

  if (!material) return null;

  const viewUrl = getMaterialViewUrl(material.id);
  const downloadUrl = getMaterialDownloadUrl(material.id);
  const badge = getMaterialFormatBadge(material);
  const ct = (material.contentType || "").toLowerCase();
  const ext = (material.fileName?.split(".").pop() || "").toLowerCase();

  const isPdf = ct.includes("pdf") || ext === "pdf";
  const isImage =
    ct.startsWith("image/") || ["png", "jpg", "jpeg", "webp"].includes(ext);
  const isText = ct.startsWith("text/") || ext === "txt";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-black/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="surface-card w-full max-w-5xl h-[88vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          className="px-4 md:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0"
          style={{
            backgroundColor: "var(--paper-bright)",
            borderBottom: "1px solid var(--paper-ruled)",
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="font-mono-code text-xs font-semibold px-2 py-1 rounded-xs shrink-0"
              style={{
                backgroundColor: "var(--sage-light)",
                color: "var(--sage)",
                border: "1px solid var(--paper-ruled)",
              }}
            >
              {badge}
            </span>
            <div className="min-w-0">
              <h3 className="font-serif-editorial text-base md:text-lg font-semibold truncate">
                {material.title}
              </h3>
              <p
                className="font-mono-code text-[11px] truncate"
                style={{ color: "var(--ink-muted)" }}
              >
                {material.level}L · {material.course}
                {material.code ? ` (${material.code})` : ""}
                {material.fileSize ? ` · ${formatBytes(material.fileSize)}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={viewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-outline text-xs py-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" /> New Tab
            </a>
            <a href={downloadUrl} className="btn-ink text-xs py-1.5">
              <Download className="w-3.5 h-3.5" /> Download
            </a>
            <button
              type="button"
              onClick={onClose}
              className="btn-outline text-xs py-1.5 px-2"
              aria-label="Close document preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        <div
          className="flex-1 min-h-0 overflow-auto flex items-center justify-center"
          style={{ backgroundColor: "var(--paper-deep)" }}
        >
          {isPdf || isText ? (
            <iframe
              src={viewUrl}
              title={material.title}
              className="w-full h-full border-0"
            />
          ) : isImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={viewUrl}
              alt={material.title}
              className="max-w-full max-h-full object-contain p-4"
            />
          ) : (
            <div className="surface-card p-8 max-w-md text-center space-y-4 m-4">
              <FileText
                className="w-10 h-10 mx-auto"
                style={{ color: "var(--sage)" }}
              />
              <div>
                <h4 className="font-serif-editorial text-xl font-semibold">
                  {material.fileName || material.title}
                </h4>
                <p
                  className="text-xs mt-1.5 leading-relaxed"
                  style={{ color: "var(--ink-muted)" }}
                >
                  This {badge} document is ready to download or open directly in your office viewer.
                </p>
              </div>
              <div className="flex justify-center gap-2.5">
                <a href={downloadUrl} className="btn-ink text-xs">
                  <Download className="w-3.5 h-3.5" /> Download File
                </a>
                <a
                  href={viewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-outline text-xs"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Directly
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
