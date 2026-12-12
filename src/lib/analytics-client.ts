const sessionStorageKey = "courtier.analytics.session";

function randomSessionId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

export function analyticsSessionId() {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.sessionStorage.getItem(sessionStorageKey);
    if (existing) return existing;
    const created = randomSessionId();
    window.sessionStorage.setItem(sessionStorageKey, created);
    return created;
  } catch {
    return randomSessionId();
  }
}

export function analyticsTrackingAllowed() {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { msDoNotTrack?: string };
  return navigator.doNotTrack !== "1" && nav.msDoNotTrack !== "1";
}

export function normalizeTenantPath(pathname: string, slug: string) {
  const prefix = `/clubs/${slug}`;
  if (pathname === prefix) return "/";
  if (pathname.startsWith(`${prefix}/`)) return pathname.slice(prefix.length) || "/";
  return pathname || "/";
}
