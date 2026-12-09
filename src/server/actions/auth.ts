"use server";

import { redirect } from "next/navigation";
import { createDevSession, destroySession } from "@/lib/auth";

export async function signInDemo(formData: FormData) {
  const email = String(formData.get("email") || "");
  const fullName = String(formData.get("fullName") || "");
  await createDevSession({ email, fullName });
  redirect("/dashboard");
}

export async function signOut() {
  await destroySession();
  redirect("/");
}
