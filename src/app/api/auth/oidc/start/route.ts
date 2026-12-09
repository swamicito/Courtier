import { NextRequest, NextResponse } from "next/server";
import { createOidcStart, oidcConfigured } from "@/lib/auth/oidc";

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 10 * 60
};

function safeNext(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/dashboard";
}

export async function GET(request: NextRequest) {
  if (!oidcConfigured()) return NextResponse.json({ error: "OIDC authentication is not configured" }, { status: 503 });
  try {
    const flow = await createOidcStart(safeNext(request.nextUrl.searchParams.get("next")));
    const response = NextResponse.redirect(flow.url);
    response.cookies.set("tc_oidc_state", flow.state, cookieOptions);
    response.cookies.set("tc_oidc_nonce", flow.nonce, cookieOptions);
    response.cookies.set("tc_oidc_verifier", flow.verifier, cookieOptions);
    response.cookies.set("tc_oidc_next", flow.nextPath, cookieOptions);
    return response;
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "OIDC start failed" }, { status: 500 });
  }
}
