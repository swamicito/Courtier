import { NextRequest, NextResponse } from "next/server";
import { completeOidcLogin, oidcConfigured } from "@/lib/auth/oidc";
import { createSessionRecord, SESSION_COOKIE } from "@/lib/auth";

function clearOidcCookies(response: NextResponse) {
  for (const name of ["tc_oidc_state", "tc_oidc_nonce", "tc_oidc_verifier", "tc_oidc_next"]) {
    response.cookies.set(name, "", { path: "/", maxAge: 0 });
  }
}

function failRedirect(request: NextRequest, message: string) {
  const url = new URL("/signin", request.url);
  url.searchParams.set("error", message);
  const response = NextResponse.redirect(url);
  clearOidcCookies(response);
  return response;
}

export async function GET(request: NextRequest) {
  if (!oidcConfigured()) return failRedirect(request, "OIDC authentication is not configured");
  const state = request.nextUrl.searchParams.get("state") || "";
  const code = request.nextUrl.searchParams.get("code") || "";
  const providerError = request.nextUrl.searchParams.get("error");
  if (providerError) return failRedirect(request, providerError);
  const expectedState = request.cookies.get("tc_oidc_state")?.value || "";
  const nonce = request.cookies.get("tc_oidc_nonce")?.value || "";
  const verifier = request.cookies.get("tc_oidc_verifier")?.value || "";
  const next = request.cookies.get("tc_oidc_next")?.value || "/dashboard";
  if (!state || !expectedState || state !== expectedState || !code || !nonce || !verifier) {
    return failRedirect(request, "Invalid or expired sign-in state");
  }
  try {
    const user = await completeOidcLogin({ code, verifier, expectedNonce: nonce });
    const session = await createSessionRecord(user.id);
    const target = next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
    const response = NextResponse.redirect(new URL(target, request.url));
    response.cookies.set(SESSION_COOKIE, session.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      expires: session.expires,
      path: "/"
    });
    clearOidcCookies(response);
    return response;
  } catch (error) {
    return failRedirect(request, error instanceof Error ? error.message : "OIDC sign-in failed");
  }
}
