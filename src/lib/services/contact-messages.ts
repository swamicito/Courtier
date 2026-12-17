import { query, many } from "@/lib/db";

function cleanText(value: unknown, max: number) {
  return String(value ?? "").replace(/[ \t]+/g, " ").trim().slice(0, max);
}

export async function createContactMessage(input: {
  clubId: string; name: string; email: string; phone?: string; subject?: string; message: string;
}) {
  const name = cleanText(input.name, 120);
  const email = cleanText(input.email, 200).toLowerCase();
  const message = String(input.message ?? "").trim().slice(0, 3000);
  if (!name) throw new Error("Name is required");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("A valid email is required");
  if (message.length < 4) throw new Error("Tell us a little more — the message is very short");
  const result = await query<{ id: string }>(
    `INSERT INTO contact_messages(club_id,name,email,phone,subject,message) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [input.clubId, name, email, cleanText(input.phone, 40), cleanText(input.subject, 160), message]
  );
  return { id: result.rows[0].id };
}

export async function listContactMessages(clubId: string) {
  return many("SELECT * FROM contact_messages WHERE club_id=$1 ORDER BY created_at DESC LIMIT 200", [clubId]);
}

export async function markContactMessage(clubId: string, id: string, status: string) {
  if (!["new", "read", "replied", "archived"].includes(status)) return;
  await query("UPDATE contact_messages SET status=$3 WHERE id=$1 AND club_id=$2", [id, clubId, status]);
}
