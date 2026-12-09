import { many, query } from "@/lib/db";

export async function upsertCourt(input: {
  id?: string;
  clubId: string;
  name: string;
  surface: string;
  indoor: boolean;
  sortOrder: number;
  active: boolean;
}) {
  const result = input.id
    ? await query(
        `UPDATE courts SET name=$3,surface=$4,indoor=$5,sort_order=$6,active=$7,updated_at=now()
         WHERE id=$1 AND club_id=$2 RETURNING *`,
        [input.id, input.clubId, input.name, input.surface, input.indoor, input.sortOrder, input.active]
      )
    : await query(
        `INSERT INTO courts(club_id,name,surface,indoor,sort_order,active) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [input.clubId, input.name, input.surface, input.indoor, input.sortOrder, input.active]
      );
  return result.rows[0];
}

export async function upsertRateBand(input: {
  id?: string;
  clubId: string;
  name: string;
  daysOfWeek: number[];
  startMinutes: number;
  endMinutes: number;
  hourlyRateCents: number;
  priority: number;
  active: boolean;
}) {
  const result = input.id
    ? await query(
        `UPDATE rate_bands SET name=$3,days_of_week=$4,start_minutes=$5,end_minutes=$6,hourly_rate_cents=$7,priority=$8,active=$9,updated_at=now()
         WHERE id=$1 AND club_id=$2 RETURNING *`,
        [input.id, input.clubId, input.name, input.daysOfWeek, input.startMinutes, input.endMinutes, input.hourlyRateCents, input.priority, input.active]
      )
    : await query(
        `INSERT INTO rate_bands(club_id,name,days_of_week,start_minutes,end_minutes,hourly_rate_cents,priority,active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [input.clubId, input.name, input.daysOfWeek, input.startMinutes, input.endMinutes, input.hourlyRateCents, input.priority, input.active]
      );
  return result.rows[0];
}

export async function updateBookingPolicy(input: {
  clubId: string;
  minDurationMinutes: number;
  maxDurationMinutes: number;
  incrementMinutes: number;
  minBookingNoticeMinutes: number;
  maxBookingDays: number;
  cancellationCutoffMinutes: number;
  holdMinutes: number;
  currency: string;
}) {
  const result = await query(
    `UPDATE booking_policies SET min_duration_minutes=$2,max_duration_minutes=$3,increment_minutes=$4,
       min_booking_notice_minutes=$5,max_booking_days=$6,cancellation_cutoff_minutes=$7,hold_minutes=$8,currency=$9,updated_at=now()
     WHERE club_id=$1 RETURNING *`,
    [
      input.clubId,
      input.minDurationMinutes,
      input.maxDurationMinutes,
      input.incrementMinutes,
      input.minBookingNoticeMinutes,
      input.maxBookingDays,
      input.cancellationCutoffMinutes,
      input.holdMinutes,
      input.currency.toUpperCase()
    ]
  );
  return result.rows[0];
}

export async function upsertOperatingHours(input: {
  clubId: string;
  hours: Array<{ weekday: number; openMinutes: number; closeMinutes: number; closed: boolean }>;
}) {
  for (const row of input.hours) {
    await query(
      `INSERT INTO operating_hours(club_id,weekday,open_minutes,close_minutes,closed) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (club_id,weekday) DO UPDATE SET open_minutes=excluded.open_minutes,close_minutes=excluded.close_minutes,closed=excluded.closed`,
      [input.clubId, row.weekday, row.openMinutes, row.closeMinutes, row.closed]
    );
  }
}

export async function upsertHoursOverride(input: {
  clubId: string;
  date: string;
  openMinutes?: number | null;
  closeMinutes?: number | null;
  closed: boolean;
  reason: string;
}) {
  const result = await query(
    `INSERT INTO hours_overrides(club_id,override_date,open_minutes,close_minutes,closed,reason)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (club_id,override_date) DO UPDATE SET open_minutes=excluded.open_minutes,close_minutes=excluded.close_minutes,closed=excluded.closed,reason=excluded.reason,updated_at=now()
     RETURNING *`,
    [input.clubId, input.date, input.openMinutes ?? null, input.closeMinutes ?? null, input.closed, input.reason]
  );
  return result.rows[0];
}

export async function listOperatingHours(clubId: string) {
  return many("SELECT * FROM operating_hours WHERE club_id = $1 ORDER BY weekday", [clubId]);
}

export async function listHoursOverrides(clubId: string) {
  return many("SELECT * FROM hours_overrides WHERE club_id = $1 ORDER BY override_date DESC LIMIT 40", [clubId]);
}

export async function upsertStaffMember(input: {
  id?: string;
  clubId: string;
  name: string;
  roleTitle?: string;
  email?: string;
  phone?: string;
  bio?: string;
  sortOrder: number;
  visible: boolean;
}) {
  const result = input.id
    ? await query(
        `UPDATE staff_members SET name=$3,role_title=$4,email=$5,phone=$6,bio=$7,sort_order=$8,visible=$9,updated_at=now()
         WHERE id=$1 AND club_id=$2 RETURNING *`,
        [input.id, input.clubId, input.name, input.roleTitle || "", input.email || null, input.phone || null, input.bio || "", input.sortOrder, input.visible]
      )
    : await query(
        `INSERT INTO staff_members(club_id,name,role_title,email,phone,bio,sort_order,visible)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [input.clubId, input.name, input.roleTitle || "", input.email || null, input.phone || null, input.bio || "", input.sortOrder, input.visible]
      );
  return result.rows[0];
}

export async function listStaffMembers(clubId: string, includeHidden = true) {
  return many(
    `SELECT * FROM staff_members WHERE club_id=$1 ${includeHidden ? "" : "AND visible"} ORDER BY sort_order,name`,
    [clubId]
  );
}
