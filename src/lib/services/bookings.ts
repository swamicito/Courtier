import crypto from "node:crypto";
import { DateTime } from "luxon";
import { isExclusionViolation, many, one, transaction } from "@/lib/db";
import { addMinutes, formatTimeInput, localDateMinutesToUtc, utcToClub } from "@/lib/time";
import type { CourtEvent } from "@/lib/types";
import {
  safelySendBookingCancelledByClubEmail,
  safelySendBookingCreatedByClubEmail,
  safelySendBookingRescheduledEmail,
  safelySendGuestCancellationEmails
} from "@/lib/services/email";
import { encryptPickupToken } from "@/lib/secure-tokens";
import {
  expireHolds,
  getBookingPolicy,
  getOperatingWindow,
  quoteCourtPrice,
  validateWithinOperatingWindow
} from "@/lib/services/schedule";

export function hashGuestToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function createGuestToken() {
  return crypto.randomBytes(32).toString("base64url");
}

export function guestTokenMatches(token: string, storedHash: string | null) {
  if (!storedHash) return false;
  const presented = Buffer.from(hashGuestToken(token), "hex");
  const stored = Buffer.from(storedHash, "hex");
  return presented.length === stored.length && crypto.timingSafeEqual(presented, stored);
}

export class BookingConflictError extends Error {
  constructor() {
    super("That court time is no longer available");
    this.name = "BookingConflictError";
  }
}

function requireEmail(email: string) {
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("A valid email address is required");
}

async function assertCourtInClub(client: Parameters<Parameters<typeof transaction>[0]>[0], clubId: string, courtId: string) {
  const result = await client.query("SELECT 1 FROM courts WHERE id = $1 AND club_id = $2 AND active", [courtId, clubId]);
  if (result.rowCount === 0) throw new Error("Court not found for this club");
}

async function validatePublicBookingWindow(input: {
  clubId: string;
  startsAt: Date;
  durationMinutes: number;
}) {
  const policy = await getBookingPolicy(input.clubId);
  if (input.durationMinutes < policy.min_duration_minutes || input.durationMinutes > policy.max_duration_minutes) {
    throw new Error(`Duration must be ${policy.min_duration_minutes}-${policy.max_duration_minutes} minutes`);
  }
  if (input.durationMinutes % policy.increment_minutes !== 0) {
    throw new Error(`Duration must use ${policy.increment_minutes}-minute increments`);
  }
  const now = Date.now();
  const earliest = now + policy.min_booking_notice_minutes * 60_000;
  const latest = now + policy.max_booking_days * 24 * 60 * 60 * 1000;
  if (input.startsAt.getTime() < earliest) throw new Error("This start time is inside the minimum booking notice window");
  if (input.startsAt.getTime() > latest) throw new Error("This start time is beyond the public booking window");
}

export async function createBookingHold(input: {
  clubId: string;
  clubTimezone: string;
  courtId: string;
  startsAt: Date;
  endsAt: Date;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
}) {
  requireEmail(input.customerEmail);
  if (!input.customerName.trim()) throw new Error("Customer name is required");
  const durationMinutes = Math.round((input.endsAt.getTime() - input.startsAt.getTime()) / 60_000);
  await validatePublicBookingWindow({ clubId: input.clubId, startsAt: input.startsAt, durationMinutes });
  const dateIso = utcToClub(input.startsAt, input.clubTimezone).date;
  const window = await getOperatingWindow(input.clubId, dateIso, input.clubTimezone);
  validateWithinOperatingWindow(window, input.startsAt, input.endsAt);
  const quote = await quoteCourtPrice({
    clubId: input.clubId,
    timezone: input.clubTimezone,
    startsAt: input.startsAt,
    endsAt: input.endsAt
  });
  const policy = await getBookingPolicy(input.clubId);
  const token = createGuestToken();
  const expiresAt = addMinutes(new Date(), policy.hold_minutes);

  try {
    const hold = await transaction(async (client) => {
      await expireHolds(input.clubId, client);
      await assertCourtInClub(client, input.clubId, input.courtId);
      const result = await client.query<CourtEvent>(
        `INSERT INTO court_events(
           club_id, court_id, event_type, event_status, starts_at, ends_at,
           customer_name, customer_email, customer_phone, source,
           quoted_total_cents, price_breakdown, currency, hold_expires_at, cancellation_token_hash, cancellation_token_ciphertext
         ) VALUES ($1,$2,'hold','active',$3,$4,$5,$6,$7,'public',$8,$9,$10,$11,$12,$13)
         RETURNING *`,
        [
          input.clubId,
          input.courtId,
          input.startsAt,
          input.endsAt,
          input.customerName.trim(),
          input.customerEmail.trim().toLowerCase(),
          input.customerPhone?.trim() || null,
          quote.totalCents,
          JSON.stringify(quote.breakdown),
          policy.currency,
          expiresAt,
          hashGuestToken(token),
          encryptPickupToken(token)
        ]
      );
      return result.rows[0];
    });
    return { hold, guestToken: token, quote };
  } catch (error) {
    if (isExclusionViolation(error)) throw new BookingConflictError();
    throw error;
  }
}

export async function createStaffReservation(input: {
  clubId: string;
  clubTimezone: string;
  courtId: string;
  startsAt: Date;
  endsAt: Date;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  source?: "staff";
  notes?: string;
  createdBy?: string;
}) {
  if (!input.customerName.trim()) throw new Error("Customer name is required");
  if (input.customerEmail) requireEmail(input.customerEmail);
  const dateIso = utcToClub(input.startsAt, input.clubTimezone).date;
  const window = await getOperatingWindow(input.clubId, dateIso, input.clubTimezone);
  validateWithinOperatingWindow(window, input.startsAt, input.endsAt);
  const quote = await quoteCourtPrice({
    clubId: input.clubId,
    timezone: input.clubTimezone,
    startsAt: input.startsAt,
    endsAt: input.endsAt
  });
  const policy = await getBookingPolicy(input.clubId);
  const token = createGuestToken();
  try {
    const reservation = await transaction(async (client) => {
      await expireHolds(input.clubId, client);
      await assertCourtInClub(client, input.clubId, input.courtId);
      const result = await client.query<CourtEvent>(
        `INSERT INTO court_events(
           club_id, court_id, event_type, event_status, starts_at, ends_at,
           customer_name, customer_email, customer_phone, source,
           quoted_total_cents, price_breakdown, currency, cancellation_token_hash, cancellation_token_ciphertext, notes, created_by
         ) VALUES ($1,$2,'reservation','confirmed',$3,$4,$5,$6,$7,'staff',$8,$9,$10,$11,$12,$13,$14)
         RETURNING *`,
        [
          input.clubId,
          input.courtId,
          input.startsAt,
          input.endsAt,
          input.customerName.trim(),
          input.customerEmail?.trim().toLowerCase() || null,
          input.customerPhone?.trim() || null,
          quote.totalCents,
          JSON.stringify(quote.breakdown),
          policy.currency,
          hashGuestToken(token),
          encryptPickupToken(token),
          input.notes || "",
          input.createdBy || null
        ]
      );
      return result.rows[0];
    });
    await safelySendBookingCreatedByClubEmail(reservation.id);
    return { reservation, guestToken: token, quote };
  } catch (error) {
    if (isExclusionViolation(error)) throw new BookingConflictError();
    throw error;
  }
}

export async function createSingleBlock(input: {
  clubId: string;
  clubTimezone: string;
  courtId: string;
  startsAt: Date;
  endsAt: Date;
  title: string;
  blockType: "lesson" | "contract" | "maintenance" | "closure" | "other";
  notes?: string;
  createdBy?: string;
}) {
  try {
    return await transaction(async (client) => {
      await expireHolds(input.clubId, client);
      await assertCourtInClub(client, input.clubId, input.courtId);
      const result = await client.query<CourtEvent>(
        `INSERT INTO court_events(
          club_id, court_id, event_type, event_status, starts_at, ends_at,
          block_title, block_type, notes, created_by
        ) VALUES ($1,$2,'block','active',$3,$4,$5,$6,$7,$8)
        RETURNING *`,
        [input.clubId, input.courtId, input.startsAt, input.endsAt, input.title, input.blockType, input.notes || "", input.createdBy || null]
      );
      return result.rows[0];
    });
  } catch (error) {
    if (isExclusionViolation(error)) throw new BookingConflictError();
    throw error;
  }
}

export async function createRecurringBlockSeries(input: {
  clubId: string;
  clubTimezone: string;
  courtId: string;
  firstDateIso: string;
  startMinutes: number;
  endMinutes: number;
  occurrences: number;
  title: string;
  blockType: "lesson" | "contract" | "maintenance" | "closure" | "other";
  notes?: string;
  createdBy?: string;
}) {
  if (input.occurrences < 1 || input.occurrences > 104) throw new Error("Occurrences must be between 1 and 104");
  const firstDate = DateTime.fromISO(input.firstDateIso, { zone: input.clubTimezone });
  if (!firstDate.isValid) throw new Error("Invalid first date");
  const weekday = firstDate.weekday;
  try {
    return await transaction(async (client) => {
      await expireHolds(input.clubId, client);
      await assertCourtInClub(client, input.clubId, input.courtId);
      const seriesResult = await client.query<{ id: string }>(
        `INSERT INTO recurring_block_series(
          club_id, court_id, title, block_type, weekday, start_minutes, end_minutes,
          series_start_date, occurrences, notes, created_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [
          input.clubId,
          input.courtId,
          input.title,
          input.blockType,
          weekday,
          input.startMinutes,
          input.endMinutes,
          input.firstDateIso,
          input.occurrences,
          input.notes || "",
          input.createdBy || null
        ]
      );
      const seriesId = seriesResult.rows[0].id;
      const inserted: CourtEvent[] = [];
      for (let index = 0; index < input.occurrences; index += 1) {
        const dateIso = firstDate.plus({ weeks: index }).toISODate()!;
        const startsAt = localDateMinutesToUtc(dateIso, input.startMinutes, input.clubTimezone);
        const endsAt = localDateMinutesToUtc(dateIso, input.endMinutes, input.clubTimezone);
        const result = await client.query<CourtEvent>(
          `INSERT INTO court_events(
            club_id, court_id, event_type, event_status, starts_at, ends_at,
            block_title, block_type, series_id, series_occurrence_date, notes, created_by
          ) VALUES ($1,$2,'block','active',$3,$4,$5,$6,$7,$8,$9,$10)
          RETURNING *`,
          [
            input.clubId,
            input.courtId,
            startsAt,
            endsAt,
            input.title,
            input.blockType,
            seriesId,
            dateIso,
            input.notes || "",
            input.createdBy || null
          ]
        );
        inserted.push(result.rows[0]);
      }
      return { seriesId, events: inserted };
    });
  } catch (error) {
    if (isExclusionViolation(error)) {
      throw new BookingConflictError();
    }
    throw error;
  }
}

export async function getHoldForCheckout(holdId: string, clubId: string) {
  return one<CourtEvent>(
    `SELECT * FROM court_events WHERE id = $1 AND club_id = $2 AND event_type = 'hold' AND event_status = 'active'`,
    [holdId, clubId]
  );
}

export async function convertHoldToReservation(input: { holdId: string; clubId?: string }) {
  return transaction(async (client) => {
    const found = await client.query<CourtEvent>(
      `SELECT * FROM court_events WHERE id = $1 AND event_type = 'hold' FOR UPDATE`,
      [input.holdId]
    );
    const hold = found.rows[0];
    if (!hold || (input.clubId && hold.club_id !== input.clubId)) throw new Error("Hold not found");
    if (hold.event_status !== "active") throw new Error("Hold is no longer active");
    if (hold.hold_expires_at && new Date(hold.hold_expires_at).getTime() <= Date.now()) {
      await client.query("UPDATE court_events SET event_status = 'expired', updated_at = now() WHERE id = $1", [hold.id]);
      throw new Error("Hold expired before payment completed");
    }
    const updated = await client.query<CourtEvent>(
      `UPDATE court_events
       SET event_type = 'reservation', event_status = 'confirmed', updated_at = now()
       WHERE id = $1 RETURNING *`,
      [hold.id]
    );
    return updated.rows[0];
  });
}

export async function markHoldExpired(holdId: string) {
  await transaction(async (client) => {
    await client.query(
      `UPDATE court_events SET event_status = 'expired', updated_at = now()
       WHERE id = $1 AND event_type = 'hold' AND event_status = 'active'`,
      [holdId]
    );
  });
}

export async function getCourtEventForClub(eventId: string, clubId: string) {
  return one<CourtEvent>("SELECT * FROM court_events WHERE id = $1 AND club_id = $2", [eventId, clubId]);
}

export async function rescheduleCourtEvent(input: {
  eventId: string;
  clubId: string;
  clubTimezone: string;
  startsAt: Date;
  endsAt: Date;
  actorUserId?: string;
}) {
  const existing = await getCourtEventForClub(input.eventId, input.clubId);
  if (!existing) throw new Error("Reservation or block not found");
  if (existing.event_status === "cancelled" || existing.event_status === "expired") throw new Error("Cancelled or expired events cannot be rescheduled");

  let quote: { totalCents: number | null; breakdown: unknown } = { totalCents: existing.quoted_total_cents, breakdown: existing.price_breakdown };
  if (existing.event_type !== "block") {
    const dateIso = utcToClub(input.startsAt, input.clubTimezone).date;
    const window = await getOperatingWindow(input.clubId, dateIso, input.clubTimezone);
    validateWithinOperatingWindow(window, input.startsAt, input.endsAt);
    quote = await quoteCourtPrice({ clubId: input.clubId, timezone: input.clubTimezone, startsAt: input.startsAt, endsAt: input.endsAt });
  }

  try {
    const event = await transaction(async (client) => {
      await expireHolds(input.clubId, client);
      const updated = await client.query<CourtEvent>(
        `UPDATE court_events
         SET starts_at = $1, ends_at = $2, quoted_total_cents = $3, price_breakdown = $4, updated_at = now()
         WHERE id = $5 AND club_id = $6 RETURNING *`,
        [input.startsAt, input.endsAt, quote.totalCents, JSON.stringify(quote.breakdown), input.eventId, input.clubId]
      );
      if (!updated.rows[0]) throw new Error("Reservation or block not found");
      await client.query(
        `INSERT INTO audit_log(club_id, user_id, action, entity_type, entity_id, metadata)
         VALUES ($1,$2,'reschedule','court_event',$3,$4)`,
        [input.clubId, input.actorUserId || null, input.eventId, JSON.stringify({ startsAt: input.startsAt, endsAt: input.endsAt })]
      );
      return updated.rows[0];
    });
    if (event.event_type === "reservation") await safelySendBookingRescheduledEmail(event.id);
    return event;
  } catch (error) {
    if (isExclusionViolation(error)) throw new BookingConflictError();
    throw error;
  }
}

export async function cancelCourtEvent(input: {
  eventId: string;
  clubId: string;
  actorUserId?: string;
  reason?: string;
}) {
  const event = await transaction(async (client) => {
    const result = await client.query<CourtEvent>(
      `UPDATE court_events
       SET event_status = 'cancelled', canceled_at = now(), canceled_by = $3, cancellation_reason = $4, updated_at = now()
       WHERE id = $1 AND club_id = $2 AND event_status <> 'cancelled'
       RETURNING *`,
      [input.eventId, input.clubId, input.actorUserId || null, input.reason || ""]
    );
    if (!result.rows[0]) throw new Error("Reservation or block not found");
    await client.query(
      `INSERT INTO audit_log(club_id, user_id, action, entity_type, entity_id, metadata)
       VALUES ($1,$2,'cancel','court_event',$3,$4)`,
      [input.clubId, input.actorUserId || null, input.eventId, JSON.stringify({ reason: input.reason || "" })]
    );
    return result.rows[0];
  });
  if (event.event_type === "reservation") await safelySendBookingCancelledByClubEmail(event.id);
  return event;
}

export async function listDayEvents(input: { clubId: string; timezone: string; dateIso: string }) {
  await expireHolds(input.clubId);
  const start = localDateMinutesToUtc(input.dateIso, 0, input.timezone);
  const end = localDateMinutesToUtc(input.dateIso, 24 * 60 - 1, input.timezone);
  return many<CourtEvent>(
    `SELECT * FROM court_events
     WHERE club_id = $1 AND tstzrange(starts_at, ends_at, '[)') && tstzrange($2::timestamptz, $3::timestamptz, '[)')
       AND event_status <> 'expired'
     ORDER BY starts_at`,
    [input.clubId, start, end]
  );
}

export async function findReservationByGuestToken(token: string) {
  return one<CourtEvent & { club_name: string; timezone: string; court_name: string }>(
    `SELECT e.*, c.name AS club_name, c.timezone, ct.name AS court_name
     FROM court_events e
     JOIN clubs c ON c.id = e.club_id
     JOIN courts ct ON ct.id = e.court_id
     WHERE e.cancellation_token_hash = $1 AND e.event_type IN ('reservation','hold')`,
    [hashGuestToken(token)]
  );
}

export async function requestGuestCancellation(token: string) {
  const reservation = await findReservationByGuestToken(token);
  if (!reservation) throw new Error("Reservation not found");
  if (reservation.event_status === "cancelled") return { state: "cancelled" as const, reservation };
  const policy = await getBookingPolicy(reservation.club_id);
  const cutoff = new Date(reservation.starts_at).getTime() - policy.cancellation_cutoff_minutes * 60_000;
  if (Date.now() <= cutoff) {
    await transaction(async (client) => {
      await client.query(
        `UPDATE court_events SET event_status = 'cancelled', canceled_at = now(), cancellation_reason = 'guest cancellation', updated_at = now()
         WHERE id = $1`,
        [reservation.id]
      );
    });
    await safelySendGuestCancellationEmails(reservation.id, false);
    return { state: "cancelled" as const, reservation };
  }
  await transaction(async (client) => {
    await client.query(
      `UPDATE court_events
       SET event_status = 'cancellation_requested', cancellation_requested_at = now(), updated_at = now()
       WHERE id = $1 AND event_status = 'confirmed'`,
      [reservation.id]
    );
  });
  await safelySendGuestCancellationEmails(reservation.id, true);
  return { state: "requested" as const, reservation };
}

export function eventTimeInputs(event: CourtEvent, timezone: string) {
  return {
    date: utcToClub(event.starts_at, timezone).date,
    startTime: formatTimeInput(event.starts_at, timezone),
    endTime: formatTimeInput(event.ends_at, timezone)
  };
}
