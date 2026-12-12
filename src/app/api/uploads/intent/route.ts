import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createUploadTarget } from "@/lib/storage";
import { authorizeAssetUpload } from "@/server/upload-auth";

const bodySchema = z.object({
  clubId: z.string().uuid(),
  filename: z.string().min(1).max(240),
  contentType: z.string().min(3).max(120),
  byteSize: z.number().int().positive(),
  purpose: z.string().max(40).optional().default("site")
});

export async function POST(request: NextRequest) {
  try {
    const body = bodySchema.parse(await request.json());
    const auth = await authorizeAssetUpload(body.clubId);
    if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status });
    const target = await createUploadTarget({
      clubId: body.clubId,
      filename: body.filename,
      contentType: body.contentType,
      byteSize: body.byteSize
    });
    return NextResponse.json(target);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not create upload target" }, { status: 400 });
  }
}
