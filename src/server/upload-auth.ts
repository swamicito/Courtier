import { getCurrentUser, getMembership, roleCan } from "@/lib/auth";
import type { Permission, User } from "@/lib/types";

const uploadPermissions: Permission[] = ["site:edit", "shop:manage"];

export async function authorizeAssetUpload(clubId: string): Promise<
  | { ok: true; user: User }
  | { ok: false; status: 401 | 403; message: string }
> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, status: 401, message: "Sign in required" };
  const membership = await getMembership(user.id, clubId);
  if (!membership || !uploadPermissions.some((permission) => roleCan(membership.role, permission))) {
    return { ok: false, status: 403, message: "Forbidden" };
  }
  return { ok: true, user };
}
