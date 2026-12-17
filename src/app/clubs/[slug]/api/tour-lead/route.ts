import { NextResponse } from "next/server";
import { getClubBySlug } from "@/lib/db/tenancy";
import { createTourLead } from "@/lib/services/tour-leads";
import { safelySendTourLeadEmails } from "@/lib/services/email";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const club = await getClubBySlug(slug);
  if (!club) return NextResponse.json({ error: "Not found" }, { status: 404 });
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  // honeypot — bots fill hidden fields, humans never see it
  if (body.website) return NextResponse.json({ ok: true });
  let leadId = "";
  try {
    const lead = await createTourLead({
      clubId: club.id,
      name: String(body.name || ""),
      email: String(body.email || ""),
      phone: String(body.phone || ""),
      notes: String(body.notes || ""),
      preferredWindows: Array.isArray(body.preferredWindows) ? body.preferredWindows.map(String) : [],
      householdInterest: Array.isArray(body.householdInterest) ? body.householdInterest.map(String) : [],
      preferredReply: (body.preferredReply === "phone" || body.preferredReply === "text" ? body.preferredReply : "email") as "email" | "phone" | "text"
    });
    leadId = lead.id;
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not save your request" }, { status: 400 });
  }
  await safelySendTourLeadEmails(leadId);
  return NextResponse.json({ ok: true });
}
