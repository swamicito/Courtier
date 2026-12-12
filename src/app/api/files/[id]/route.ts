import { NextRequest, NextResponse } from "next/server";
import { Readable } from "node:stream";
import { getCurrentUser, getMembership, roleCan } from "@/lib/auth";
import { getAsset, getObjectStream, statObject } from "@/lib/storage";

type ByteRange = { start: number; end: number };

function parseRangeHeader(value: string | null, totalSize: number): ByteRange | "invalid" | null {
  if (!value) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(value.trim());
  if (!match || (!match[1] && !match[2])) return "invalid";
  let start: number;
  let end: number;
  if (!match[1]) {
    const suffixLength = Number(match[2]);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) return "invalid";
    start = Math.max(0, totalSize - suffixLength);
    end = totalSize - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Number(match[2]) : totalSize - 1;
  }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= totalSize || end < start) return "invalid";
  return { start, end: Math.min(end, totalSize - 1) };
}

async function authorizedForAsset(asset: NonNullable<Awaited<ReturnType<typeof getAsset>>>) {
  if (asset.visibility === "public") return true;
  const user = await getCurrentUser();
  const membership = user && await getMembership(user.id, asset.club_id);
  return !!(membership && ["site:edit" as const, "shop:manage" as const].some((permission) => roleCan(membership.role, permission)));
}

async function serveFile(request: NextRequest, id: string, includeBody: boolean) {
  const asset = await getAsset(id);
  if (!asset) return new NextResponse("Not found", { status: 404 });
  if (!await authorizedForAsset(asset)) return new NextResponse("Not found", { status: 404 });
  const stat = await statObject(asset.storage_key, asset.content_type);
  if (!stat || stat.size <= 0) return new NextResponse("Not found", { status: 404 });

  const range = parseRangeHeader(request.headers.get("range"), stat.size);
  if (range === "invalid") {
    return new NextResponse("Range not satisfiable", {
      status: 416,
      headers: { "content-range": `bytes */${stat.size}`, "accept-ranges": "bytes" }
    });
  }

  const contentLength = range ? range.end - range.start + 1 : stat.size;
  const headers: Record<string, string> = {
    "content-type": stat.contentType,
    "content-length": String(contentLength),
    "accept-ranges": "bytes",
    "cache-control": asset.visibility === "public" ? "public, max-age=3600" : "private, no-store",
    "content-disposition": `inline; filename="${asset.filename.replace(/[\"\r\n]+/g, "")}"`,
    "x-content-type-options": "nosniff"
  };
  if (range) headers["content-range"] = `bytes ${range.start}-${range.end}/${stat.size}`;
  if (!includeBody) return new NextResponse(null, { status: range ? 206 : 200, headers });

  const object = await getObjectStream(asset.storage_key, asset.content_type, range || undefined);
  if (!object) return new NextResponse("Not found", { status: 404 });
  const stream = Readable.toWeb(object.stream) as unknown as ReadableStream;
  return new NextResponse(stream, { status: range ? 206 : 200, headers });
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return serveFile(request, id, true);
}

export async function HEAD(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return serveFile(request, id, false);
}
