import crypto from "node:crypto";
import { many, one, query } from "@/lib/db";

export const DEFAULT_WAIVER_TEMPLATE = `ASSUMPTION OF RISK, RELEASE OF LIABILITY, AND INDEMNIFICATION AGREEMENT

In consideration of being permitted to use the facilities, courts, and services of {CLUB_NAME} (the "Club"), I, the undersigned, hereby acknowledge and agree as follows:

1. ASSUMPTION OF RISK. I understand that tennis and related activities involve inherent risks, including but not limited to bodily injury, muscle strains, sprains, fractures, cardiac events, contact with other participants or equipment, and slips or falls on court surfaces. I knowingly and voluntarily assume all such risks, whether known or unknown, arising from my use of the Club's facilities or participation in its programs.

2. RELEASE OF LIABILITY. I, for myself and on behalf of my heirs, assigns, personal representatives, and next of kin, hereby release, waive, and discharge the Club, its owners, officers, employees, coaches, contractors, and agents (collectively, the "Released Parties") from any and all liability, claims, demands, actions, or causes of action whatsoever arising out of or related to any loss, damage, injury, or death that may be sustained by me or to any property belonging to me while participating in activities at the Club, whether caused by the ordinary negligence of the Released Parties or otherwise, to the fullest extent permitted by law.

3. MEDICAL FITNESS. I represent that I am physically fit and have no medical condition that would prevent my safe participation in tennis activities. I authorize the Club to secure emergency medical treatment on my behalf if I am unable to consent, and I agree to be responsible for any costs of such treatment.

4. SPECTATORS AND MINORS. I understand that spectators enter the facility at their own risk. If I am signing on behalf of a minor participant, I represent that I am the parent or legal guardian of the minor, I accept all terms herein on the minor's behalf, and I agree to supervise any minors in my care in non-court areas of the facility.

5. FACILITY RULES. I agree to comply with all posted and communicated Club rules, including court entry and exit procedures, footwear requirements, and direction from Club staff regarding safety matters. I understand the Club may suspend or revoke court privileges for violation of its rules.

6. INDEMNIFICATION. I agree to indemnify and hold harmless the Released Parties from any loss, liability, damage, or cost, including reasonable attorneys' fees, that they may incur arising out of my participation in activities at the Club or my breach of this agreement.

I HAVE READ THIS AGREEMENT, FULLY UNDERSTAND ITS TERMS, UNDERSTAND THAT I HAVE GIVEN UP SUBSTANTIAL RIGHTS BY SIGNING IT, AND SIGN IT FREELY AND VOLUNTARILY. I intend this electronic signature, captured with the date, time, and version of this document, to be the legally binding equivalent of a handwritten signature.`;

export function waiverTextForClub(club: { name: string; waiver_text?: string | null }): string {
  return (club.waiver_text?.trim() || DEFAULT_WAIVER_TEMPLATE).replaceAll("{CLUB_NAME}", club.name);
}

export function waiverHash(text: string) {
  return crypto.createHash("sha256").update(text).digest("hex").slice(0, 16);
}

export async function createWaiver(input: {
  clubId: string;
  holdId?: string;
  signerName: string;
  signerEmail: string;
  waiverText: string;
  signatureImage: string;
  signatureType?: "drawn" | "typed";
  userAgent?: string;
  ipAddress?: string;
}) {
  if (!input.signatureImage || input.signatureImage.length < 100) throw new Error("A signature is required");
  if (input.signatureImage.length > 400_000) throw new Error("Signature image is too large");
  return one<{ id: string }>(
    `INSERT INTO liability_waivers(club_id,hold_id,signer_name,signer_email,waiver_text,waiver_hash,signature_image,signature_type,agreed_checkbox,user_agent,ip_address)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true,$9,$10) RETURNING id`,
    [
      input.clubId,
      input.holdId || null,
      input.signerName.trim(),
      input.signerEmail.trim().toLowerCase(),
      input.waiverText,
      waiverHash(input.waiverText),
      input.signatureImage,
      input.signatureType || "drawn",
      (input.userAgent || "").slice(0, 300),
      (input.ipAddress || "").slice(0, 64)
    ]
  );
}

export async function getWaiverForHold(holdId: string) {
  return one<{ id: string; signed_at: Date }>(
    "SELECT id, signed_at FROM liability_waivers WHERE hold_id=$1 ORDER BY signed_at DESC LIMIT 1",
    [holdId]
  );
}

export async function listWaivers(clubId: string, limit = 100) {
  return many<{
    id: string; signer_name: string; signer_email: string; waiver_hash: string;
    signature_image: string; signature_type: string; signed_at: Date; hold_id: string | null;
  }>(
    `SELECT id, signer_name, signer_email, waiver_hash, signature_image, signature_type, signed_at, hold_id
       FROM liability_waivers WHERE club_id=$1 ORDER BY signed_at DESC LIMIT $2`,
    [clubId, limit]
  );
}

export async function countWaivers(clubId: string) {
  const row = await query<{ count: string }>("SELECT count(*) FROM liability_waivers WHERE club_id=$1", [clubId]);
  return Number(row.rows[0]?.count || 0);
}
