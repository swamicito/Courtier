import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { confirmUploadedAsset } from "@/lib/storage";
import { authorizeAssetUpload } from "@/server/upload-auth";

const bodySchema = z.object({
  clubId: z.string().uuid(),
  storageKey: z.string().min(20).max(500),
  filename: z.string().min(1).max(240),
  contentType: z.string().min(3).max(120),
  byteSize: z.number().int().positive(),
  purpose: z.string().max(40).optional().default("site"),
  width: z.number().int().positive().max(20000).nullish(),
  height: z.number().int().positive().max(20000).nullish(),
  durationSeconds: z.number().positive().max(14_400).nullish(),
  posterAssetId: z.string().uuid().nullish()
});

export async function POST(request: NextRequest) {
  try {
    const body = bodySchema.parse(await request.json());
    const auth = await authorizeAssetUpload(body.clubId);
    if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status });
    const asset = await confirmUploadedAsset({
      clubId: body.clubId,
      storageKey: body.storageKey,
      filename: body.filename,
      contentType: body.contentType,
      byteSize: body.byteSize,
      purpose: body.purpose,
      width: body.width ?? null,
      height: body.height ?? null,
      durationSeconds: body.durationSeconds ?? null,
      posterAssetId: body.posterAssetId ?? null,
      createdBy: auth.user.id
    });
    return NextResponse.json({ asset });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not confirm upload" }, { status: 400 });
  }
}
