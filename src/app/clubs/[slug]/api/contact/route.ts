import { NextResponse } from "next/server";
import { getClubBySlug } from "@/lib/db/tenancy";
import { createContactMessage } from "@/lib/services/contact-messages";
import { safelySendContactMessageEmails } from "@/lib/services/email";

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
  if (body.website) return NextResponse.json({ ok: true }); // honeypot
  let messageId = "";
  try {
    const message = await createContactMessage({
      clubId: club.id,
      name: String(body.name || ""),
      email: String(body.email || ""),
      phone: String(body.phone || ""),
      subject: String(body.subject || ""),
      message: String(body.message || "")
    });
    messageId = message.id;
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not send" }, { status: 400 });
  }
  await safelySendContactMessageEmails(messageId);
  return NextResponse.json({ ok: true });
}
