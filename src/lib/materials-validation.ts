import { VALID_LEVELS } from "@/db/schema";

// Hard 8 GB total-storage cap (2 GB safety buffer under 10 GB object storage free tier)
export const MAX_TOTAL_STORAGE_BYTES = 8 * 1024 * 1024 * 1024;

// Per-file upload cap: 25 MB (supports compiled past-question PDFs & lecture slide decks)
export const MAX_MATERIAL_FILE_BYTES = 25 * 1024 * 1024;

// 1.5 MB raw binary chunks — safely under serverless 4.5 MB request body limits & HTTP SQL payload caps
export const MATERIAL_CHUNK_SIZE_BYTES = Math.floor(1.5 * 1024 * 1024);

export const ALLOWED_MATERIAL_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
]);

const EXTENSION_TO_MIME: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
};

export function resolveMaterialContentType(fileName: string, rawContentType?: string | null): string | null {
  const trimmedType = (rawContentType || "").trim().toLowerCase();
  if (trimmedType && ALLOWED_MATERIAL_MIME_TYPES.has(trimmedType)) {
    return trimmedType;
  }

  const ext = fileName.split(".").pop()?.trim().toLowerCase() || "";
  if (ext && EXTENSION_TO_MIME[ext]) {
    if (!trimmedType || trimmedType === "application/octet-stream") {
      return EXTENSION_TO_MIME[ext];
    }
    // Some browsers report non-standard Office/PDF vendor MIME strings; trust known extension
    return EXTENSION_TO_MIME[ext];
  }

  return null;
}

export function validateMaterialInput(input: {
  level: string;
  course: string;
  title: string;
  fileName: string;
  fileSize: number;
  contentType?: string | null;
}): { error?: string; resolvedContentType?: string } {
  const level = input.level.trim();
  const course = input.course.trim();
  const title = input.title.trim();
  const fileName = input.fileName.trim();

  if (!fileName || !course || !title || !VALID_LEVELS.includes(level as (typeof VALID_LEVELS)[number])) {
    return { error: "Please fill all required fields and attach a file." };
  }

  if (!Number.isFinite(input.fileSize) || input.fileSize <= 0) {
    return { error: "The selected file appears to be empty." };
  }

  if (input.fileSize > MAX_MATERIAL_FILE_BYTES) {
    return { error: "File exceeds the 25 MB maximum size limit." };
  }

  const resolvedContentType = resolveMaterialContentType(fileName, input.contentType);
  if (!resolvedContentType) {
    return {
      error: "Unsupported file format. Accepted formats: PDF, PNG, JPG, DOC, DOCX, PPT, PPTX, or TXT.",
    };
  }

  return { resolvedContentType };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}
