import { query, many, one } from "@/lib/db";

export type TourLeadInput = {
  clubId: string;
  name: string;
  email: string;
  phone?: string;
  preferredWindows: string[];
  householdInterest: string[];
  preferredReply: "email" | "phone" | "text";
  notes?: string;
  source?: string;
};

const WINDOW_VALUES = new Set(["weekday_morning", "weekday_midday", "weekday_evening", "weekend"]);
const INTEREST_VALUES = new Set(["tennis", "squash", "fitness", "aquatics", "family", "dining"]);
const REPLY_VALUES = new Set(["email", "phone", "text"]);

function cleanText(value: unknown, max: number) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

export async function createTourLead(input: TourLeadInput) {
  const name = cleanText(input.name, 120);
  const email = cleanText(input.email, 200).toLowerCase();
  if (!name) throw new Error("Name is required");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("A valid email is required");
  const windows = (input.preferredWindows || []).filter((w) => WINDOW_VALUES.has(w));
  const interests = (input.householdInterest || []).filter((i) => INTEREST_VALUES.has(i));
  const reply = REPLY_VALUES.has(input.preferredReply) ? input.preferredReply : "email";
  const result = await query(
    `INSERT INTO tour_leads(club_id,name,email,phone,preferred_windows,household_interest,preferred_reply,notes,source)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [
      input.clubId, name, email, cleanText(input.phone, 40),
      windows, interests, reply, cleanText(input.notes, 1000),
      cleanText(input.source || "website", 40)
    ]
  );
  return { id: result.rows[0].id as string };
}

export async function listTourLeads(clubId: string) {
  return many(
    `SELECT l.*, s.name AS owner_name FROM tour_leads l
     LEFT JOIN staff_members s ON s.id = l.owner_staff_id
     WHERE l.club_id=$1 ORDER BY l.created_at DESC LIMIT 200`,
    [clubId]
  );
}

export async function updateTourLead(clubId: string, leadId: string, input: { status?: string; ownerStaffId?: string | null; disposition?: string; nextAction?: string }) {
  const existing = await one<{ id: string }>("SELECT id FROM tour_leads WHERE id=$1 AND club_id=$2", [leadId, clubId]);
  if (!existing) throw new Error("Lead not found");
  const status = input.status && ["new", "contacted", "tour_scheduled", "completed", "closed"].includes(input.status) ? input.status : undefined;
  await query(
    `UPDATE tour_leads SET
       status = COALESCE($3, status),
       owner_staff_id = CASE WHEN $4::text IS NULL THEN owner_staff_id ELSE $4::uuid END,
       disposition = COALESCE($5, disposition),
       next_action = COALESCE($6, next_action),
       updated_at = now()
     WHERE id=$1 AND club_id=$2`,
    [leadId, clubId, status ?? null, input.ownerStaffId ?? null, input.disposition != null ? cleanText(input.disposition, 500) : null, input.nextAction != null ? cleanText(input.nextAction, 500) : null]
  );
}
