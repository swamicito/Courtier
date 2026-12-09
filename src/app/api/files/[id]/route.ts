import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, getMembership, roleCan } from "@/lib/auth";
import { getAsset, getObject } from "@/lib/storage";

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const asset = await getAsset(id);
  if (!asset) return new NextResponse("Not found", { status: 404 });
  if (asset.visibility !== "public") {
    const user = await getCurrentUser();
    const membership = user && await getMembership(user.id, asset.club_id);
    const allowed = membership && ["site:edit" as const, "shop:manage" as const].some((permission) => roleCan(membership.role, permission));
    if (!allowed) return new NextResponse("Not found", { status: 404 });
  }
  const object = await getObject(asset.storage_key, asset.content_type);
  if (!object) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(object.bytes), {
    headers: {
      "content-type": object.contentType,
      "cache-control": asset.visibility === "public" ? "public, max-age=3600" : "private, no-store",
      "content-disposition": `inline; filename="${asset.filename.replace(/[\"\r\n]+/g, "")}"`
    }
  });
}
