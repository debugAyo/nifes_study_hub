import { MATERIAL_CHUNK_SIZE_BYTES } from "@/lib/materials-validation";
import { toFriendlyError } from "@/lib/friendly-error";

export interface UploadProgressState {
  percentUploaded: number;
  percentRemaining: number;
  uploadedBytes: number;
  totalBytes: number;
  phase: "uploading" | "finalizing" | "complete";
  statusLabel: string;
}

interface XhrRequestOptions {
  url: string;
  method?: "POST" | "PUT";
  headers?: Record<string, string>;
  body: Document | XMLHttpRequestBodyInit | null;
  token?: string | null;
  signal?: AbortSignal;
  onUploadProgress?: (loaded: number, total: number) => void;
}

interface XhrResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T | null;
  errorMessage?: string;
}

export function sendWithXhr<T = Record<string, unknown>>(opts: XhrRequestOptions): Promise<XhrResult<T>> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open(opts.method || "POST", opts.url, true);
    xhr.withCredentials = true;

    if (opts.token) {
      xhr.setRequestHeader("Authorization", `Bearer ${opts.token}`);
    }
    if (opts.headers) {
      for (const [k, v] of Object.entries(opts.headers)) {
        xhr.setRequestHeader(k, v);
      }
    }

    const onAbortSignal = () => {
      try {
        xhr.abort();
      } catch {
        // ignore
      }
    };

    if (opts.signal) {
      if (opts.signal.aborted) {
        resolve({ ok: false, status: 0, data: null, errorMessage: "Upload cancelled." });
        return;
      }
      opts.signal.addEventListener("abort", onAbortSignal, { once: true });
    }

    if (opts.onUploadProgress && xhr.upload) {
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable) {
          opts.onUploadProgress?.(evt.loaded, evt.total);
        } else {
          opts.onUploadProgress?.(evt.loaded, 0);
        }
      };
    }

    const cleanup = () => {
      if (opts.signal) {
        opts.signal.removeEventListener("abort", onAbortSignal);
      }
    };

    xhr.onload = () => {
      cleanup();
      const rawText = typeof xhr.responseText === "string" ? xhr.responseText : "";
      let parsed: Record<string, unknown> | null = null;
      if (rawText) {
        try {
          parsed = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          parsed = null;
        }
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({ ok: true, status: xhr.status, data: (parsed as T) || null });
        return;
      }

      if (xhr.status === 413) {
        resolve({
          ok: false,
          status: 413,
          data: null,
          errorMessage: "File payload exceeded single-request limit.",
        });
        return;
      }

      const apiErr = typeof parsed?.error === "string" ? parsed.error : null;
      resolve({
        ok: false,
        status: xhr.status,
        data: null,
        errorMessage: toFriendlyError(
          apiErr,
          xhr.status === 401
            ? "Your session expired. Please refresh the page and sign in again."
            : "Upload could not be completed right now — we are working on it."
        ),
      });
    };

    xhr.onerror = () => {
      cleanup();
      resolve({
        ok: false,
        status: 0,
        data: null,
        errorMessage: "Network connection interrupted during upload. Please check your connection and try again.",
      });
    };

    xhr.onabort = () => {
      cleanup();
      resolve({
        ok: false,
        status: 0,
        data: null,
        errorMessage: "Upload cancelled.",
      });
    };

    try {
      xhr.send(opts.body);
    } catch {
      cleanup();
      resolve({
        ok: false,
        status: 0,
        data: null,
        errorMessage: "Could not start file upload — we are working on it.",
      });
    }
  });
}

// Files <= 3 MB can transfer in one request; larger files stream in 1.5 MB chunks
const SINGLE_REQUEST_THRESHOLD_BYTES = 3 * 1024 * 1024;

export async function uploadMaterialWithProgress(params: {
  file: File;
  level: string;
  course: string;
  code: string;
  title: string;
  type: string;
  getAuthToken: () => Promise<string | null>;
  onProgress: (state: UploadProgressState) => void;
  signal?: AbortSignal;
}): Promise<{ ok: boolean; error?: string; data?: unknown }> {
  const { file, level, course, code, title, type, getAuthToken, onProgress, signal } = params;
  const totalBytes = file.size;

  const emitProgress = (
    uploadedBytes: number,
    phase: UploadProgressState["phase"],
    statusLabel: string,
    overridePercent?: number
  ) => {
    const clampedBytes = Math.max(0, Math.min(totalBytes, uploadedBytes));
    const computedPct =
      overridePercent !== undefined
        ? overridePercent
        : totalBytes > 0
        ? Math.min(96, Math.max(0, Math.round((clampedBytes / totalBytes) * 96)))
        : 0;
    const pct = Math.max(0, Math.min(100, computedPct));
    onProgress({
      percentUploaded: pct,
      percentRemaining: Math.max(0, 100 - pct),
      uploadedBytes: clampedBytes,
      totalBytes,
      phase,
      statusLabel,
    });
  };

  emitProgress(0, "uploading", "Preparing upload…", 0);

  // Fast path for smaller files (<= 3 MB), with automatic chunked fallback if gateway ever returns 413
  if (totalBytes <= SINGLE_REQUEST_THRESHOLD_BYTES) {
    const token = await getAuthToken().catch(() => null);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("level", level);
    fd.append("course", course);
    fd.append("code", code);
    fd.append("title", title);
    fd.append("type", type);

    const singleRes = await sendWithXhr<{ data?: unknown }>({
      url: "/api/materials",
      method: "POST",
      body: fd,
      token,
      signal,
      onUploadProgress: (loaded, total) => {
        const approxFileLoaded = total > 0 ? Math.min(totalBytes, Math.round((loaded / total) * totalBytes)) : Math.min(totalBytes, loaded);
        if (loaded >= total && total > 0) {
          emitProgress(totalBytes, "finalizing", "Saving material to archive…", 97);
        } else {
          emitProgress(approxFileLoaded, "uploading", "Uploading material…");
        }
      },
    });

    if (singleRes.ok) {
      emitProgress(totalBytes, "complete", "Upload complete", 100);
      return { ok: true, data: singleRes.data?.data };
    }

    if (singleRes.status !== 413) {
      return { ok: false, error: singleRes.errorMessage || "Upload failed." };
    }
    // If 413 occurred unexpectedly, seamlessly continue into chunked upload below
  }

  // Chunked upload pipeline for files up to 25 MB (bypasses 4.5 MB serverless body limit)
  const initToken = await getAuthToken().catch(() => null);
  const initRes = await sendWithXhr<{ uploadId: string; chunkSize: number }>({
    url: "/api/materials/upload?action=init",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      level,
      course,
      code,
      title,
      type,
      fileName: file.name,
      fileSize: file.size,
      contentType: file.type,
    }),
    token: initToken,
    signal,
  });

  if (!initRes.ok || !initRes.data?.uploadId) {
    return { ok: false, error: initRes.errorMessage || "Could not initialize upload." };
  }

  const uploadId = initRes.data.uploadId;
  const chunkSize = initRes.data.chunkSize || MATERIAL_CHUNK_SIZE_BYTES;
  const totalChunks = Math.ceil(totalBytes / chunkSize);

  const abortRemoteChunks = async () => {
    const tok = await getAuthToken().catch(() => null);
    await sendWithXhr({
      url: "/api/materials/upload?action=abort",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uploadId }),
      token: tok,
    }).catch(() => null);
  };

  for (let index = 0; index < totalChunks; index++) {
    if (signal?.aborted) {
      await abortRemoteChunks();
      return { ok: false, error: "Upload cancelled." };
    }

    const start = index * chunkSize;
    const end = Math.min(totalBytes, start + chunkSize);
    const slice = file.slice(start, end);
    const expectedSliceSize = end - start;

    let chunkSucceeded = false;
    let lastError = "Upload failed.";

    // Up to 2 attempts per chunk to tolerate brief mobile/Wi-Fi drops
    for (let attempt = 0; attempt < 2; attempt++) {
      const chunkToken = await getAuthToken().catch(() => null);
      const chunkRes = await sendWithXhr({
        url: `/api/materials/upload?action=chunk&uploadId=${encodeURIComponent(uploadId)}&index=${index}`,
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: slice,
        token: chunkToken,
        signal,
        onUploadProgress: (loaded) => {
          const currentUploaded = start + Math.min(expectedSliceSize, loaded);
          emitProgress(
            currentUploaded,
            "uploading",
            totalChunks > 1
              ? `Uploading part ${index + 1} of ${totalChunks}…`
              : "Uploading material…"
          );
        },
      });

      if (chunkRes.ok) {
        chunkSucceeded = true;
        emitProgress(
          end,
          "uploading",
          totalChunks > 1
            ? `Uploaded part ${index + 1} of ${totalChunks}`
            : "Uploading material…"
        );
        break;
      }

      lastError = chunkRes.errorMessage || "Chunk upload failed.";
      if (signal?.aborted || (chunkRes.status >= 400 && chunkRes.status < 500 && chunkRes.status !== 408 && chunkRes.status !== 429)) {
        break;
      }
    }

    if (!chunkSucceeded) {
      await abortRemoteChunks();
      return { ok: false, error: lastError };
    }
  }

  emitProgress(totalBytes, "finalizing", "Finalizing and publishing to archive…", 98);

  const completeToken = await getAuthToken().catch(() => null);
  const completeRes = await sendWithXhr<{ data?: unknown }>({
    url: "/api/materials/upload?action=complete",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      uploadId,
      totalChunks,
      level,
      course,
      code,
      title,
      type,
      fileName: file.name,
      fileSize: file.size,
      contentType: file.type,
    }),
    token: completeToken,
    signal,
  });

  if (!completeRes.ok) {
    await abortRemoteChunks();
    return { ok: false, error: completeRes.errorMessage || "Could not finalize upload." };
  }

  emitProgress(totalBytes, "complete", "Upload complete", 100);
  return { ok: true, data: completeRes.data?.data };
}
