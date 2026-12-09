import { many } from "@/lib/db";
import { getCourts, getRateBands } from "@/lib/services/schedule";
import { listOperatingHours, listStaffMembers } from "@/lib/services/operations";
import { listProducts } from "@/lib/services/shop";
import type { Club } from "@/lib/types";

export async function loadSiteData(club: Club, includeDrafts = false) {
  const programStatus = includeDrafts ? "" : "AND status = 'published'";
  const postStatus = includeDrafts ? "" : "AND status = 'published'";
  const announcementStatus = includeDrafts ? "" : "AND status = 'published'";
  const [courts, rateBands, hours, staff, programs, posts, announcements, products] = await Promise.all([
    getCourts(club.id),
    getRateBands(club.id),
    listOperatingHours(club.id),
    listStaffMembers(club.id, includeDrafts),
    many(
      `SELECT * FROM program_sessions WHERE club_id=$1 ${programStatus} ORDER BY audience,start_date NULLS LAST,title`,
      [club.id]
    ),
    many(
      `SELECT * FROM posts WHERE club_id=$1 ${postStatus} ORDER BY COALESCE(published_at,created_at) DESC LIMIT 12`,
      [club.id]
    ),
    many(
      `SELECT * FROM announcements WHERE club_id=$1 ${announcementStatus} ORDER BY starts_at DESC LIMIT 10`,
      [club.id]
    ),
    listProducts(club.id, includeDrafts)
  ]);
  const activeAnnouncements = includeDrafts
    ? announcements
    : announcements.filter((a) => new Date(a.starts_at).getTime() <= Date.now() && new Date(a.ends_at).getTime() >= Date.now());
  return { courts, rateBands, hours, staff, programs, posts, announcements: activeAnnouncements, products };
}
