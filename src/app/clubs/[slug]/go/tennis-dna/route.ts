import { redirect } from "next/navigation";
import { getClubBySlug } from "@/lib/db/tenancy";
import { recordAnalyticsEvent } from "@/lib/services/analytics";

export const dynamic = "force-dynamic";

// Documented partner page — registration happens with Tennis DNA, not the club.
const TENNIS_DNA_URL = "https://www.tennis-dna.com/club/indoor-tennis-club-mclean-virginia-2/";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const club = await getClubBySlug(slug);
  if (club) {
    // Record the referral click only — never an enrollment, never personal details.
    try {
      await recordAnalyticsEvent({ clubId: club.id, eventType: "partner_click", path: `/go/tennis-dna` });
    } catch {
      // analytics must never block a referral
    }
  }
  redirect(TENNIS_DNA_URL);
}
