import type { ActionState } from "@/lib/types";

export function ok(message: string): ActionState {
  return { ok: true, message };
}

export function fail(error: unknown, formData?: FormData, fields?: string[]): ActionState {
  const values: Record<string, string> = {};
  if (formData && fields) {
    for (const field of fields) {
      const value = formData.get(field);
      values[field] = typeof value === "string" ? value : "";
    }
  }
  return {
    ok: false,
    message: error instanceof Error ? error.message : "Something went wrong",
    values
  };
}

export function str(formData: FormData, key: string, fallback = "") {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : fallback;
}

export function bool(formData: FormData, key: string) {
  return formData.get(key) === "on" || formData.get(key) === "true";
}

export function int(formData: FormData, key: string, fallback = 0) {
  const value = Number(str(formData, key));
  return Number.isFinite(value) ? Math.trunc(value) : fallback;
}

export function cents(formData: FormData, key: string) {
  const value = Number(str(formData, key));
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100);
}
