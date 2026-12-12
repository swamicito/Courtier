import { NextRequest, NextResponse } from "next/server";
import { extractSubdomainSlug } from "@/lib/tenant-host";

export function proxy(request: NextRequest) {
  const host = request.headers.get("host") || "";
  const root = process.env.PLATFORM_ROOT_DOMAIN || "localhost:3000";
  const slug = extractSubdomainSlug(host, root);
  if (!slug) return NextResponse.next();
  const url = request.nextUrl.clone();
  if (!url.pathname.startsWith(`/clubs/${slug}`)) {
    url.pathname = `/clubs/${slug}${url.pathname === "/" ? "" : url.pathname}`;
    return NextResponse.rewrite(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/files|api/public|api/uploads).*)"]
};
