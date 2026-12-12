import { NextRequest, NextResponse } from "next/server";
import { objectStorageProvider, putObject, validateAssetUpload, verifyLocalUploadToken } from "@/lib/storage";

export async function PUT(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  try {
    if (objectStorageProvider() !== "local") return NextResponse.json({ error: "Local upload target is unavailable" }, { status: 404 });
    const { token } = await context.params;
    const payload = verifyLocalUploadToken(token);
    if (!payload) return NextResponse.json({ error: "Upload link is invalid or expired" }, { status: 401 });
    const contentType = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (contentType !== payload.contentType) return NextResponse.json({ error: "Upload content type mismatch" }, { status: 400 });
    const bytes = Buffer.from(await request.arrayBuffer());
    if (bytes.byteLength !== payload.byteSize) return NextResponse.json({ error: "Upload size mismatch" }, { status: 400 });
    validateAssetUpload({ contentType: payload.contentType, byteSize: bytes.byteLength });
    await putObject(payload.storageKey, bytes, payload.contentType);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Upload failed" }, { status: 400 });
  }
}
