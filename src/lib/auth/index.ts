import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { many, one, query, transaction } from "@/lib/db";
import { permissionsByRole, type Permission, type Role, type User } from "@/lib/types";

export const SESSION_COOKIE = "tc_session";
const SESSION_DAYS = 14;

export function authProvider() {
  return process.env.AUTH_PROVIDER || (process.env.NODE_ENV === "production" ? "oidc" : "dev");
}

function sha256(value: string) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function assertDevAuthAllowed() {
  if (authProvider() !== "dev") {
    throw new Error("Only the dev identity adapter is configured in this environment");
  }
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEV_AUTH_IN_PRODUCTION !== "true") {
    throw new Error("Dev authentication must not be used in production; configure managed authentication");
  }
}

export async function createDevSession(input: { email: string; fullName?: string; accessCode?: string }) {
  assertDevAuthAllowed();
  const requiredAccessCode = process.env.DEMO_ACCESS_CODE;
  if (requiredAccessCode && input.accessCode !== requiredAccessCode) {
    throw new Error("The demo access code is incorrect");
  }
  const email = input.email.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Enter a valid email address");
  const fullName = input.fullName?.trim() || email.split("@")[0];
  const user = await transaction(async (client) => {
    const existing = await client.query<User>("SELECT * FROM users WHERE email = $1", [email]);
    if (existing.rows[0]) return existing.rows[0];
    const inserted = await client.query<User>(
      "INSERT INTO users(email, full_name, auth_provider) VALUES ($1, $2, 'dev') RETURNING *",
      [email, fullName]
    );
    return inserted.rows[0];
  });
  await createSessionForUser(user.id);
  return user;
}

export async function createSessionRecord(userId: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await query("INSERT INTO user_sessions(user_id, token_hash, expires_at) VALUES ($1, $2, $3)", [
    userId,
    sha256(token),
    expires
  ]);
  return { token, expires };
}

export async function createSessionForUser(userId: string) {
  const session = await createSessionRecord(userId);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, session.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    expires: session.expires,
    path: "/"
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await query("DELETE FROM user_sessions WHERE token_hash = $1", [sha256(token)]);
  }
  jar.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<User | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = await one<User & { session_id: string; expires_at: Date }>(
    `SELECT u.*, s.id AS session_id, s.expires_at
     FROM user_sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1`,
    [sha256(token)]
  );
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await query("DELETE FROM user_sessions WHERE id = $1", [row.session_id]);
    return null;
  }
  return { id: row.id, email: row.email, full_name: row.full_name, auth_provider: row.auth_provider, auth_subject: row.auth_subject };
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return user;
}

export type Membership = { club_id: string; user_id: string; role: Role };

export async function membershipsForUser(userId: string) {
  return many<Membership & { club_name: string; slug: string }>(
    `SELECT m.*, c.name AS club_name, c.slug FROM club_memberships m JOIN clubs c ON c.id = m.club_id WHERE m.user_id = $1 ORDER BY c.name`,
    [userId]
  );
}

export async function getMembership(userId: string, clubId: string) {
  return one<Membership>("SELECT * FROM club_memberships WHERE user_id = $1 AND club_id = $2", [userId, clubId]);
}

export function roleCan(role: Role, permission: Permission) {
  return permissionsByRole[role].includes(permission);
}

export async function userCan(userId: string, clubId: string, permission: Permission) {
  const membership = await getMembership(userId, clubId);
  return !!membership && roleCan(membership.role, permission);
}

export async function requireClubPermission(user: User, clubId: string, permission: Permission) {
  const membership = await getMembership(user.id, clubId);
  if (!membership || !roleCan(membership.role, permission)) {
    throw new Error("Forbidden");
  }
  return membership;
}

export async function requireAnyClubPermission(user: User, clubId: string, permissions: Permission[]) {
  const membership = await getMembership(user.id, clubId);
  if (!membership || !permissions.some((permission) => roleCan(membership.role, permission))) {
    throw new Error("Forbidden");
  }
  return membership;
}

export async function requireAnyClubMembership(user: User, clubId: string) {
  const membership = await getMembership(user.id, clubId);
  if (!membership) throw new Error("Forbidden");
  return membership;
}

export async function usersForClub(clubId: string) {
  return many<User & { role: Role }>(
    `SELECT u.*, m.role FROM club_memberships m JOIN users u ON u.id = m.user_id WHERE m.club_id = $1 ORDER BY u.full_name`,
    [clubId]
  );
}
