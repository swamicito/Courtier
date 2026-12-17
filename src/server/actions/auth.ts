"use server";

import { redirect } from "next/navigation";
import { createDevSession, destroySession } from "@/lib/auth";

export async function signInDemo(formData: FormData) {
  const email = String(formData.get("email") || "");
  const fullName = String(formData.get("fullName") || "");
  const accessCode = String(formData.get("accessCode") || "");
  try {
    await createDevSession({ email, fullName, accessCode });
  } catch {
    redirect("/signin?error=The%20demo%20access%20code%20is%20incorrect");
  }
  redirect("/dashboard");
}

export async function signOut() {
  await destroySession();
  redirect("/");
}
