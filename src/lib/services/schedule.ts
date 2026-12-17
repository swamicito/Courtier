import { DateTime } from "luxon";
import { getPool, many, one, type DbClient } from "@/lib/db";
import { localDateMinutesToUtc, minutesToTime12, utcToClub } from "@/lib/time";
import type { BookingPolicy, Court, RateBand } from "@/lib/types";

export type OperatingWindow = {
  date: string;
  closed: boolean;
  openMinutes: number;
  closeMinutes: number;
  openAt: Date;
  closeAt: Date;
  reason: string;
  source: "weekly" | "override";
};

export async function getBookingPolicy(clubId: string, client?: DbClient) {
  const runner = (client || getPool()) as import("pg").PoolClient;
  const result = await runner.query<BookingPolicy>("SELECT * FROM booking_policies WHERE club_id = $1", [clubId]);
  if (!result.rows[0]) throw new Error("Booking policy is missing");
  return result.rows[0];
}

export async function getCourts(clubId: string, includeInactive = false) {
  return many<Court>(
    `SELECT * FROM courts WHERE club_id = $1 ${includeInactive ? "" : "AND active"} ORDER BY sort_order, name`,
    [clubId]
  );
}

export async function getRateBands(clubId: string) {
  return many<RateBand>(
    "SELECT * FROM rate_bands WHERE club_id = $1 AND active ORDER BY priority DESC, start_minutes",
    [clubId]
  );
}

export async function getOperatingWindow(clubId: string, dateIso: string, timezone: string): Promise<OperatingWindow> {
  const weekday = DateTime.fromISO(dateIso, { zone: timezone }).weekday;
  const override = await one<{
    open_minutes: number | null;
    close_minutes: number | null;
    closed: boolean;
    reason: string;
  }>("SELECT * FROM hours_overrides WHERE club_id = $1 AND override_date = $2", [clubId, dateIso]);

  if (override) {
    const openMinutes = override.open_minutes ?? 0;
    const closeMinutes = override.close_minutes ?? 0;
    return {
      date: dateIso,
      closed: override.closed,
      openMinutes,
      closeMinutes,
      openAt: localDateMinutesToUtc(dateIso, openMinutes, timezone),
      closeAt: localDateMinutesToUtc(dateIso, closeMinutes, timezone),
      reason: override.reason,
      source: "override"
    };
  }

  const weekly = await one<{
    open_minutes: number;
    close_minutes: number;
    closed: boolean;
  }>("SELECT * FROM operating_hours WHERE club_id = $1 AND weekday = $2", [clubId, weekday]);
  if (!weekly) throw new Error(`Operating hours are missing for weekday ${weekday}`);
  return {
    date: dateIso,
    closed: weekly.closed,
    openMinutes: weekly.open_minutes,
    closeMinutes: weekly.close_minutes,
    openAt: localDateMinutesToUtc(dateIso, weekly.open_minutes, timezone),
    closeAt: localDateMinutesToUtc(dateIso, weekly.close_minutes, timezone),
    reason: "",
    source: "weekly"
  };
}

export function validateWithinOperatingWindow(window: OperatingWindow, startsAt: Date, endsAt: Date) {
  if (window.closed) {
    throw new Error(window.reason ? `Club is closed: ${window.reason}` : "Club is closed on that date");
  }
  if (startsAt < window.openAt || endsAt > window.closeAt) {
    throw new Error(
      `Reservation must be within operating hours (${minutesToTime12(window.openMinutes)}-${minutesToTime12(window.closeMinutes)} club time)`
    );
  }
}

function rateForMinute(bands: RateBand[], weekday: number, minuteOfDay: number) {
  return bands.find(
    (band) => band.days_of_week.includes(weekday) && minuteOfDay >= band.start_minutes && minuteOfDay < band.end_minutes
  );
}

export type PriceBreakdownSegment = {
  bandId: string;
  bandName: string;
  startsAt: string;
  endsAt: string;
  minutes: number;
  hourlyRateCents: number;
  amountCents: number;
};

/**
 * Prices a reservation at minute precision. When a reservation crosses rate
 * bands, each minute is priced using the band in effect at that minute. Exact
 * fractional cents are aggregated across the whole reservation and rounded
 * once; segment amounts are then penny-adjusted so they sum to the saved
 * total. Later rate edits never mutate this stored quote.
 */
export async function quoteCourtPrice(input: {
  clubId: string;
  timezone: string;
  startsAt: Date;
  endsAt: Date;
  rateBands?: RateBand[];
}) {
  if (input.endsAt <= input.startsAt) throw new Error("End time must be after start time");
  const bands = input.rateBands || await getRateBands(input.clubId);
  if (bands.length === 0) throw new Error("No active rate bands are configured");

  const totalMinutes = Math.round((input.endsAt.getTime() - input.startsAt.getTime()) / 60_000);
  if (totalMinutes <= 0) throw new Error("Reservation duration must be at least one minute");

  const segments: Array<Omit<PriceBreakdownSegment, "amountCents"> & { exactCents: number }> = [];
  let exactTotal = 0;
  let cursor = new Date(input.startsAt);
  let current: (typeof segments)[number] | null = null;

  for (let i = 0; i < totalMinutes; i += 1) {
    const parts = utcToClub(cursor, input.timezone);
    const band = rateForMinute(bands, parts.weekday, parts.minutes);
    if (!band) {
      throw new Error(`No rate band covers ${parts.display} in the club timezone`);
    }
    const minuteCents = band.hourly_rate_cents / 60;
    exactTotal += minuteCents;
    if (current && current.bandId === band.id) {
      current.minutes += 1;
      current.exactCents += minuteCents;
      current.endsAt = new Date(cursor.getTime() + 60_000).toISOString();
    } else {
      current = {
        bandId: band.id,
        bandName: band.name,
        startsAt: cursor.toISOString(),
        endsAt: new Date(cursor.getTime() + 60_000).toISOString(),
        minutes: 1,
        hourlyRateCents: band.hourly_rate_cents,
        exactCents: minuteCents
      };
      segments.push(current);
    }
    cursor = new Date(cursor.getTime() + 60_000);
  }

  const totalCents = Math.round(exactTotal);
  let allocated = 0;
  const breakdown: PriceBreakdownSegment[] = segments.map((segment, index) => {
    let amountCents = Math.round(segment.exactCents);
    if (index === segments.length - 1) amountCents = totalCents - allocated;
    allocated += amountCents;
    return {
      bandId: segment.bandId,
      bandName: segment.bandName,
      startsAt: segment.startsAt,
      endsAt: segment.endsAt,
      minutes: segment.minutes,
      hourlyRateCents: segment.hourlyRateCents,
      amountCents
    };
  });

  return { totalCents, breakdown };
}

export type AvailabilitySlot = {
  startsAt: string;
  endsAt: string;
  display: string;
  priceCents: number;
};

export type CourtAvailability = {
  court: Court;
  slots: AvailabilitySlot[];
  events: Array<{
    id: string;
    eventType: string;
    eventStatus: string;
    startsAt: string;
    endsAt: string;
    title: string;
    customerName?: string | null;
  }>;
};

async function activeEventsForRange(clubId: string, startsAt: Date, endsAt: Date) {
  return many<{
    id: string;
    court_id: string;
    event_type: string;
    event_status: string;
    starts_at: Date;
    ends_at: Date;
    customer_name: string | null;
    block_title: string | null;
  }>(
    `SELECT id, court_id, event_type, event_status, starts_at, ends_at, customer_name, block_title
     FROM court_events
     WHERE club_id = $1 AND tstzrange(starts_at, ends_at, '[)') && tstzrange($2::timestamptz, $3::timestamptz, '[)')
       AND ((event_type = 'hold' AND event_status = 'active') OR
            (event_type = 'reservation' AND event_status IN ('confirmed','cancellation_requested')) OR
            (event_type = 'block' AND event_status = 'active'))
     ORDER BY starts_at`,
    [clubId, startsAt, endsAt]
  );
}

export async function getAvailability(input: {
  clubId: string;
  timezone: string;
  dateIso: string;
  durationMinutes: number;
  publicOnly?: boolean;
}) {
  await expireHolds(input.clubId);
  const policy = await getBookingPolicy(input.clubId);
  if (input.durationMinutes < policy.min_duration_minutes || input.durationMinutes > policy.max_duration_minutes) {
    throw new Error(`Duration must be ${policy.min_duration_minutes}-${policy.max_duration_minutes} minutes`);
  }
  if (input.durationMinutes % policy.increment_minutes !== 0) {
    throw new Error(`Duration must use ${policy.increment_minutes}-minute increments`);
  }
  const window = await getOperatingWindow(input.clubId, input.dateIso, input.timezone);
  const courts = await getCourts(input.clubId);
  if (window.closed) {
    return { window, courts: courts.map((court) => ({ court, slots: [], events: [] })) };
  }
  const events = await activeEventsForRange(input.clubId, window.openAt, window.closeAt);
  const rateBands = await getRateBands(input.clubId);
  const now = new Date();
  const earliest = new Date(now.getTime() + policy.min_booking_notice_minutes * 60_000);
  const latest = new Date(now.getTime() + policy.max_booking_days * 24 * 60 * 60 * 1000);

  const availability: CourtAvailability[] = [];
  for (const court of courts) {
    const courtEvents = events.filter((event) => event.court_id === court.id);
    const slots: AvailabilitySlot[] = [];
    for (
      let minute = window.openMinutes;
      minute + input.durationMinutes <= window.closeMinutes;
      minute += policy.increment_minutes
    ) {
      const startsAt = localDateMinutesToUtc(input.dateIso, minute, input.timezone);
      const endsAt = localDateMinutesToUtc(input.dateIso, minute + input.durationMinutes, input.timezone);
      if (input.publicOnly && (startsAt < earliest || startsAt > latest)) continue;
      const overlaps = courtEvents.some((event) => new Date(event.starts_at) < endsAt && new Date(event.ends_at) > startsAt);
      if (overlaps) continue;
      const quote = await quoteCourtPrice({ clubId: input.clubId, timezone: input.timezone, startsAt, endsAt, rateBands });
      const startParts = utcToClub(startsAt, input.timezone);
      const endParts = utcToClub(endsAt, input.timezone);
      slots.push({
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        display: `${startParts.time12}-${endParts.time12}`,
        priceCents: quote.totalCents
      });
    }
    availability.push({
      court,
      slots,
      events: courtEvents.map((event) => ({
        id: event.id,
        eventType: event.event_type,
        eventStatus: event.event_status,
        startsAt: new Date(event.starts_at).toISOString(),
        endsAt: new Date(event.ends_at).toISOString(),
        title: event.event_type === "block" ? event.block_title || "Blocked" : event.customer_name || "Reserved",
        customerName: event.customer_name
      }))
    });
  }
  return { window, courts: availability };
}

export async function expireHolds(clubId?: string, client?: DbClient) {
  const runner = (client || getPool()) as import("pg").PoolClient;
  if (clubId) {
    await runner.query(
      `UPDATE court_events SET event_status = 'expired', updated_at = now()
       WHERE club_id = $1 AND event_type = 'hold' AND event_status = 'active' AND hold_expires_at <= now()`,
      [clubId]
    );
  } else {
    await runner.query(
      `UPDATE court_events SET event_status = 'expired', updated_at = now()
       WHERE event_type = 'hold' AND event_status = 'active' AND hold_expires_at <= now()`
    );
  }
}
