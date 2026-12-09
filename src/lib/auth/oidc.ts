import crypto from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { transaction } from "@/lib/db";
import type { User } from "@/lib/types";

type Discovery = {
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  issuer: string;
};

let discoveryCache: Promise<Discovery> | undefined;

function baseUrl() {
  return (process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function oidcConfigured() {
  return !!(process.env.OIDC_ISSUER && process.env.OIDC_CLIENT_ID);
}

function issuerUrl() {
  const issuer = process.env.OIDC_ISSUER;
  if (!issuer) throw new Error("OIDC_ISSUER is not configured");
  return issuer.replace(/\/$/, "");
}

function clientId() {
  const value = process.env.OIDC_CLIENT_ID;
  if (!value) throw new Error("OIDC_CLIENT_ID is not configured");
  return value;
}

async function discover(): Promise<Discovery> {
  if (!discoveryCache) {
    discoveryCache = fetch(`${issuerUrl()}/.well-known/openid-configuration`, { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error("OIDC discovery failed");
      const metadata = await response.json() as Partial<Discovery>;
      if (!metadata.authorization_endpoint || !metadata.token_endpoint || !metadata.jwks_uri || !metadata.issuer) {
        throw new Error("OIDC discovery document is incomplete");
      }
      if (metadata.issuer.replace(/\/$/, "") !== issuerUrl()) throw new Error("OIDC discovery issuer mismatch");
      return metadata as Discovery;
    }).catch((error) => {
      discoveryCache = undefined;
      throw error;
    });
  }
  return discoveryCache;
}

export function oidcRedirectUri() {
  return `${baseUrl()}/api/auth/oidc/callback`;
}

function randomUrlSafe(bytes = 32) {
  return crypto.randomBytes(bytes).toString("base64url");
}

export async function createOidcStart(nextPath: string) {
  const metadata = await discover();
  const state = randomUrlSafe();
  const nonce = randomUrlSafe();
  const verifier = randomUrlSafe(48);
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  const url = new URL(metadata.authorization_endpoint);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId());
  url.searchParams.set("redirect_uri", oidcRedirectUri());
  url.searchParams.set("scope", process.env.OIDC_SCOPE || "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("nonce", nonce);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  return { url: url.toString(), state, nonce, verifier, nextPath };
}

async function exchangeCode(input: { code: string; verifier: string }, metadata: Discovery) {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: oidcRedirectUri(),
    code_verifier: input.verifier
  });
  const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded" };
  if (process.env.OIDC_CLIENT_SECRET) {
    headers.authorization = `Basic ${Buffer.from(`${clientId()}:${process.env.OIDC_CLIENT_SECRET}`).toString("base64")}`;
  } else {
    body.set("client_id", clientId());
  }
  const response = await fetch(metadata.token_endpoint, { method: "POST", headers, body, cache: "no-store" });
  const json = await response.json().catch(() => ({})) as { id_token?: string; error?: string; error_description?: string };
  if (!response.ok || !json.id_token) {
    throw new Error(json.error_description || json.error || "OIDC token exchange failed");
  }
  return json.id_token;
}

export async function completeOidcLogin(input: { code: string; verifier: string; expectedNonce: string }) {
  const metadata = await discover();
  const idToken = await exchangeCode(input, metadata);
  const keys = createRemoteJWKSet(new URL(metadata.jwks_uri));
  const { payload } = await jwtVerify(idToken, keys, {
    issuer: metadata.issuer,
    audience: clientId()
  });
  if (payload.nonce !== input.expectedNonce) throw new Error("OIDC nonce mismatch");
  if (!payload.sub) throw new Error("OIDC subject is missing");
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("OIDC provider did not return a usable email claim");
  if (payload.email_verified !== true) throw new Error("OIDC email address is not verified");
  const fullName = typeof payload.name === "string" && payload.name.trim() ? payload.name.trim() : email.split("@")[0];
  return provisionOidcUser({ subject: payload.sub, email, fullName });
}

async function provisionOidcUser(input: { subject: string; email: string; fullName: string }) {
  return transaction(async (client) => {
    const bySubject = await client.query<User>(
      "SELECT * FROM users WHERE auth_provider='oidc' AND auth_subject=$1",
      [input.subject]
    );
    if (bySubject.rows[0]) {
      const updated = await client.query<User>(
        "UPDATE users SET email=$2, full_name=$3, updated_at=now() WHERE id=$1 RETURNING *",
        [bySubject.rows[0].id, input.email, input.fullName]
      );
      return updated.rows[0];
    }
    const byEmail = await client.query<User>("SELECT * FROM users WHERE email=$1", [input.email]);
    if (byEmail.rows[0]) {
      const existing = byEmail.rows[0];
      if (existing.auth_subject && existing.auth_subject !== input.subject) {
        throw new Error("This email is already linked to a different authentication subject");
      }
      const linked = await client.query<User>(
        "UPDATE users SET auth_provider='oidc', auth_subject=$2, full_name=$3, updated_at=now() WHERE id=$1 RETURNING *",
        [existing.id, input.subject, input.fullName]
      );
      return linked.rows[0];
    }
    const inserted = await client.query<User>(
      "INSERT INTO users(email,full_name,auth_provider,auth_subject) VALUES ($1,$2,'oidc',$3) RETURNING *",
      [input.email, input.fullName, input.subject]
    );
    return inserted.rows[0];
  });
}

