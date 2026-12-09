"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { requireClubPermission, requireUser } from "@/lib/auth";
import type { ActionState, Role } from "@/lib/types";
import { fail, ok, str } from "@/server/actions/helpers";

export async function saveMembershipAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "staff:manage");
    const email = str(formData, "email").toLowerCase();
    const role = str(formData, "role", "front_desk") as Role;
    if (!["owner", "front_desk", "content_editor"].includes(role)) throw new Error("Invalid role");
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Enter a valid email");
    await query(
      `INSERT INTO users(email, full_name, auth_provider) VALUES ($1,$2,'dev')
       ON CONFLICT (email) DO NOTHING`,
      [email, str(formData, "fullName") || email.split("@")[0]]
    );
    await query(
      `INSERT INTO club_memberships(club_id,user_id,role)
       SELECT $1,u.id,$3 FROM users u WHERE u.email=$2
       ON CONFLICT (club_id,user_id) DO UPDATE SET role=excluded.role`,
      [clubId, email, role]
    );
    revalidatePath(`/dashboard/${clubId}/settings`);
    return ok("Staff membership saved");
  } catch (error) {
    return fail(error, formData, ["email", "fullName", "role"]);
  }
}
