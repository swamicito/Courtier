import { one } from "@/lib/db";
import type { Club } from "@/lib/types";
import { extractSubdomainSlug } from "@/lib/tenant-host";

export async function getClubBySlug(slug: string) {
  return one<Club>("SELECT * FROM clubs WHERE slug = $1", [slug]);
}

export async function getClubById(id: string) {
  return one<Club>("SELECT * FROM clubs WHERE id = $1", [id]);
}

export async function getClubByVerifiedDomain(domain: string) {
  return one<Club>(
    `SELECT c.* FROM clubs c
     JOIN club_domains d ON d.club_id = c.id
     WHERE d.domain = $1 AND d.verified_at IS NOT NULL`,
    [domain.toLowerCase()]
  );
}


/**
 * Central tenant resolution seam. Local development uses /clubs/:slug;
 * production subdomains are rewritten by middleware, and verified custom
 * domains can use getClubByVerifiedDomain without changing renderers.
 */
export async function resolveTenant(input: { host: string; pathname: string }) {
  const root = process.env.PLATFORM_ROOT_DOMAIN || "localhost:3000";
  const subSlug = extractSubdomainSlug(input.host, root);
  if (subSlug) return { type: "subdomain" as const, slug: subSlug };
  const hostOnly = input.host.toLowerCase().split(":")[0];
  const byDomain = await getClubByVerifiedDomain(hostOnly);
  if (byDomain) return { type: "custom-domain" as const, slug: byDomain.slug };
  const match = /^\/clubs\/([^/]+)/.exec(input.pathname);
  if (match) return { type: "path" as const, slug: decodeURIComponent(match[1]) };
  return null;
}
