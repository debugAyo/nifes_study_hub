import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { materials, materialUploadChunks } from "@/db/schema";
import { requireProfile, isAdminRole } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { uploadToR2 } from "@/lib/r2";
import {
  MATERIAL_CHUNK_SIZE_BYTES,
  MAX_MATERIAL_FILE_BYTES,
  MAX_TOTAL_STORAGE_BYTES,
  validateMaterialInput,
} from "@/lib/materials-validation";

const MAX_SINGLE_CHUNK_BYTES = 2 * 1024 * 1024; // 2 MB hard ceiling per chunk request
const MAX_CHUNKS_PER_UPLOAD = Math.ceil(MAX_MATERIAL_FILE_BYTES / MATERIAL_CHUNK_SIZE_BYTES) + 4;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  const profile = await requireProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized. Please sign in again." }, { status: 401 });
  }

  const action = req.nextUrl.searchParams.get("action") || "";
  const db = getDb();

  if (action === "init") {
    const rl = checkRateLimit(`mat-init:${profile.clerkId}`, 15, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "Too many uploads started. Please wait a moment." }, { status: 429 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid upload initialization payload." }, { status: 400 });
    }

    const level = String(body.level || "");
    const course = String(body.course || "").trim();
    const title = String(body.title || "").trim();
    const fileName = String(body.fileName || "").trim();
    const fileSize = Number(body.fileSize || 0);
    const contentType = String(body.contentType || "");

    const check = validateMaterialInput({ level, course, title, fileName, fileSize, contentType });
    if (check.error) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    // Cleanup abandoned chunk rows older than 30 minutes (best-effort)
    const cutoff = new Date(Date.now() - 30 * 60 * 1000);
    await db
      .delete(materialUploadChunks)
      .where(lt(materialUploadChunks.createdAt, cutoff))
      .catch(() => null);

    const [usage] = await db
      .select({ totalBytes: sql<number>`coalesce(sum(${materials.fileSize}), 0)` })
      .from(materials);
    const currentTotal = Number(usage?.totalBytes || 0);
    if (currentTotal + fileSize > MAX_TOTAL_STORAGE_BYTES) {
      return NextResponse.json(
        { error: "Archive storage quota reached. Please contact an Academic Admin." },
        { status: 507 }
      );
    }

    return NextResponse.json({
      uploadId: crypto.randomUUID(),
      chunkSize: MATERIAL_CHUNK_SIZE_BYTES,
    });
  }

  if (action === "chunk") {
    const rl = checkRateLimit(`mat-chunk:${profile.clerkId}`, 250, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "Upload rate limit exceeded. Please wait a moment." }, { status: 429 });
    }

    const uploadId = (req.nextUrl.searchParams.get("uploadId") || "").trim();
    const indexRaw = req.nextUrl.searchParams.get("index");
    const chunkIndex = indexRaw !== null ? Number(indexRaw) : NaN;

    if (!UUID_RE.test(uploadId) || !Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= MAX_CHUNKS_PER_UPLOAD) {
      return NextResponse.json({ error: "Invalid chunk upload parameters." }, { status: 400 });
    }

    const ab = await req.arrayBuffer();
    if (ab.byteLength <= 0 || ab.byteLength > MAX_SINGLE_CHUNK_BYTES) {
      return NextResponse.json({ error: "Chunk size out of allowed bounds." }, { status: 400 });
    }

    const dataBase64 = Buffer.from(ab).toString("base64");

    await db
      .insert(materialUploadChunks)
      .values({
        uploadId,
        userId: profile.clerkId,
        chunkIndex,
        byteLength: ab.byteLength,
        dataBase64,
      })
      .onConflictDoUpdate({
        target: [materialUploadChunks.uploadId, materialUploadChunks.chunkIndex],
        set: {
          userId: profile.clerkId,
          byteLength: ab.byteLength,
          dataBase64,
        },
      });

    return NextResponse.json({ ok: true, index: chunkIndex, receivedBytes: ab.byteLength });
  }

  if (action === "complete") {
    const rl = checkRateLimit(`mat-complete:${profile.clerkId}`, 15, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "Too many uploads. Please wait a moment." }, { status: 429 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid upload completion payload." }, { status: 400 });
    }

    const uploadId = String(body.uploadId || "").trim();
    const totalChunks = Number(body.totalChunks || 0);
    const level = String(body.level || "");
    const course = String(body.course || "").trim();
    const code = String(body.code || "").trim();
    const title = String(body.title || "").trim();
    const type = String(body.type || "Past Question PDF").trim() || "Past Question PDF";
    const fileName = String(body.fileName || "").trim();
    const fileSize = Number(body.fileSize || 0);
    const contentType = String(body.contentType || "");

    if (!UUID_RE.test(uploadId) || !Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > MAX_CHUNKS_PER_UPLOAD) {
      return NextResponse.json({ error: "Invalid upload session details." }, { status: 400 });
    }

    const check = validateMaterialInput({ level, course, title, fileName, fileSize, contentType });
    if (check.error || !check.resolvedContentType) {
      return NextResponse.json({ error: check.error || "Invalid material metadata." }, { status: 400 });
    }

    try {
      // 1. Verify chunk manifest first without pulling large payloads in a single query
      const metaRows = await db
        .select({
          chunkIndex: materialUploadChunks.chunkIndex,
          byteLength: materialUploadChunks.byteLength,
        })
        .from(materialUploadChunks)
        .where(
          and(
            eq(materialUploadChunks.uploadId, uploadId),
            eq(materialUploadChunks.userId, profile.clerkId)
          )
        )
        .orderBy(asc(materialUploadChunks.chunkIndex));

      if (metaRows.length !== totalChunks) {
        return NextResponse.json(
          { error: "Some file parts did not arrive cleanly. Please try uploading again." },
          { status: 400 }
        );
      }

      let assembledSize = 0;
      for (let i = 0; i < totalChunks; i++) {
        if (metaRows[i].chunkIndex !== i) {
          return NextResponse.json(
            { error: "Upload sequence was interrupted. Please try uploading again." },
            { status: 400 }
          );
        }
        assembledSize += Number(metaRows[i].byteLength || 0);
      }

      if (assembledSize !== fileSize) {
        return NextResponse.json(
          { error: "Uploaded file size mismatch. Please try uploading again." },
          { status: 400 }
        );
      }

      // Re-check 8 GB archive storage cap prior to object storage write
      const [usage] = await db
        .select({ totalBytes: sql<number>`coalesce(sum(${materials.fileSize}), 0)` })
        .from(materials);
      const currentTotal = Number(usage?.totalBytes || 0);
      if (currentTotal + fileSize > MAX_TOTAL_STORAGE_BYTES) {
        return NextResponse.json(
          { error: "Archive storage quota reached. Please contact an Academic Admin." },
          { status: 507 }
        );
      }

      // 2. Fetch chunks in small batches of 3 so each HTTP SQL response stays well under Neon HTTP limits
      const buffers: Buffer[] = new Array(totalChunks);
      const BATCH_SIZE = 3;
      for (let start = 0; start < totalChunks; start += BATCH_SIZE) {
        const end = Math.min(start + BATCH_SIZE, totalChunks);
        const indices: number[] = [];
        for (let idx = start; idx < end; idx++) indices.push(idx);

        await Promise.all(
          indices.map(async (idx) => {
            const [row] = await db
              .select({ dataBase64: materialUploadChunks.dataBase64 })
              .from(materialUploadChunks)
              .where(
                and(
                  eq(materialUploadChunks.uploadId, uploadId),
                  eq(materialUploadChunks.userId, profile.clerkId),
                  eq(materialUploadChunks.chunkIndex, idx)
                )
              )
              .limit(1);

            if (!row?.dataBase64) {
              throw new Error(`Missing chunk ${idx}`);
            }
            buffers[idx] = Buffer.from(row.dataBase64, "base64");
          })
        );
      }

      const fullBuffer = Buffer.concat(buffers);

      // 3. Persist file to object storage
      const { key, publicUrl } = await uploadToR2({
        folder: "materials",
        userId: profile.clerkId,
        fileName,
        contentType: check.resolvedContentType,
        body: fullBuffer,
      });

      const status = isAdminRole(profile.role) ? "approved" : "pending";
      const [created] = await db
        .insert(materials)
        .values({
          level,
          course,
          code,
          title,
          type,
          fileUrl: publicUrl,
          fileKey: key,
          fileName,
          fileSize,
          contentType: check.resolvedContentType,
          userId: profile.clerkId,
          status,
          reviewedBy: status === "approved" ? profile.clerkId : null,
          reviewedAt: status === "approved" ? new Date() : null,
        })
        .returning();

      return NextResponse.json({ data: created }, { status: 201 });
    } catch (err) {
      console.error("[api/materials/upload] Complete error:", err);
      return NextResponse.json(
        { error: "We could not finalize your file upload right now — we are working on it." },
        { status: 500 }
      );
    } finally {
      await db
        .delete(materialUploadChunks)
        .where(
          and(
            eq(materialUploadChunks.uploadId, uploadId),
            eq(materialUploadChunks.userId, profile.clerkId)
          )
        )
        .catch(() => null);
    }
  }

  if (action === "abort") {
    const body = await req.json().catch(() => null);
    const uploadId = String(body?.uploadId || "").trim();
    if (UUID_RE.test(uploadId)) {
      await db
        .delete(materialUploadChunks)
        .where(
          and(
            eq(materialUploadChunks.uploadId, uploadId),
            eq(materialUploadChunks.userId, profile.clerkId)
          )
        )
        .catch(() => null);
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown upload action." }, { status: 400 });
}
