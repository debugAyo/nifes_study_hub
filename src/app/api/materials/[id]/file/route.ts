import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { materials } from "@/db/schema";
import { requireProfile, isAdminRole, getAccessibleLevels } from "@/lib/auth";
import { canUserAccessMaterial } from "@/lib/material-access";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const profile = await requireProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const materialId = Number(id);
  if (!Number.isInteger(materialId) || materialId <= 0) {
    return NextResponse.json({ error: "Invalid material identifier." }, { status: 400 });
  }

  const db = getDb();
  const [item] = await db
    .select()
    .from(materials)
    .where(eq(materials.id, materialId))
    .limit(1);

  if (!item || !item.fileUrl) {
    return NextResponse.json({ error: "Material not found." }, { status: 404 });
  }

  const isOwner = item.userId === profile.clerkId;
  const isAdmin = isAdminRole(profile.role);
  const accessible = getAccessibleLevels(profile);

  if (!isAdmin && !accessible.includes(item.level) && !isOwner) {
    return NextResponse.json(
      { error: "This material belongs to another academic level." },
      { status: 403 }
    );
  }

  if (!isAdmin && !isOwner && item.status !== "approved") {
    return NextResponse.json(
      { error: "This material is currently awaiting Admin moderation." },
      { status: 403 }
    );
  }

  if (!canUserAccessMaterial(item, profile)) {
    return NextResponse.json(
      { error: "Access to this document is restricted." },
      { status: 403 }
    );
  }

  const forwardHeaders: Record<string, string> = {};
  const rangeHeader = req.headers.get("range");
  if (rangeHeader) {
    forwardHeaders["Range"] = rangeHeader;
  }

  let upstream: Response;
  try {
    upstream = await fetch(item.fileUrl, {
      headers: forwardHeaders,
    });
  } catch (err) {
    console.error("[api/materials/[id]/file] Upstream fetch error:", err);
    return NextResponse.json(
      { error: "Could not load document right now — we are working on it." },
      { status: 502 }
    );
  }

  if (!upstream.ok && upstream.status !== 206) {
    return NextResponse.json(
      { error: "Document file is temporarily unavailable." },
      { status: 502 }
    );
  }

  const forceDownload = req.nextUrl.searchParams.get("download") === "1";
  const rawName = (item.fileName || item.title || `material-${item.id}`).replace(/["\r\n]/g, "_");
  const contentType =
    item.contentType ||
    upstream.headers.get("content-type") ||
    "application/octet-stream";

  const resHeaders = new Headers();
  resHeaders.set("Content-Type", contentType);
  resHeaders.set(
    "Content-Disposition",
    `${forceDownload ? "attachment" : "inline"}; filename="${encodeURIComponent(rawName).replace(/%20/g, " ")}"`
  );
  resHeaders.set("Cache-Control", "private, max-age=3600");
  resHeaders.set("Accept-Ranges", "bytes");

  const contentLength = upstream.headers.get("content-length");
  if (contentLength) resHeaders.set("Content-Length", contentLength);

  const contentRange = upstream.headers.get("content-range");
  if (contentRange) resHeaders.set("Content-Range", contentRange);

  return new NextResponse(upstream.body, {
    status: upstream.status === 206 ? 206 : 200,
    headers: resHeaders,
  });
}
