import { many, one, query } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { decryptPickupToken } from "@/lib/secure-tokens";
import { utcToClub } from "@/lib/time";

export type EmailTemplate =
  | "order_confirmation"
  | "ready_for_pickup"
  | "staff_order_received"
  | "order_cancelled"
  | "booking_confirmation"
  | "staff_booking_confirmation"
  | "booking_created_by_club"
  | "booking_rescheduled"
  | "booking_cancelled_by_club"
  | "booking_cancellation_confirmed"
  | "staff_booking_cancelled"
  | "booking_cancellation_requested"
  | "staff_cancellation_requested"
  | "payment_receipt"
  | "refund_receipt"
  | "contact_message_confirmation"
  | "staff_contact_message"
  | "tour_lead_confirmation"
  | "staff_tour_lead";

export type TransactionalEmailRow = {
  id: string;
  club_id: string;
  order_id: string | null;
  court_event_id: string | null;
  payment_id: string | null;
  contact_message_id: string | null;
  tour_lead_id: string | null;
  recipient: string;
  template: EmailTemplate;
  audience: "customer" | "staff";
  reply_to: string | null;
  dedupe_key: string;
  subject: string;
  status: "queued" | "sent" | "failed";
  provider: string;
  provider_message_id: string | null;
  error: string;
  attempts: number;
  sent_at: Date | string | null;
  created_at: Date | string;
};

type StoredEmailRow = TransactionalEmailRow & { text_body: string; html_body: string };

type ClubFields = {
  club_name: string;
  club_email: string | null;
  club_phone: string | null;
  timezone: string;
  address_line1: string | null;
  city: string | null;
  region: string | null;
  postal_code: string | null;
};

type RenderedEmail = { subject: string; text: string; html: string; replyTo?: string | null };
type EmailSection = { title: string; lines: string[] };

function escapeHtml(value: string) {
  return value.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char] || char);
}

function configuredProvider() {
  const explicit = (process.env.TRANSACTIONAL_EMAIL_PROVIDER || "").trim().toLowerCase();
  if (explicit) return explicit;
  if (process.env.RESEND_API_KEY) return "resend";
  return process.env.NODE_ENV === "production" ? "unconfigured" : "log";
}

function appBaseUrl() {
  return (process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
}

function firstName(name: string | null | undefined) {
  return (name || "").trim().split(/\s+/)[0] || "there";
}

function addressLines(club: ClubFields) {
  const line = [club.address_line1, [club.city, club.region, club.postal_code].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return line ? [line] : [];
}

function clubFooterLines(club: ClubFields) {
  return [
    ...addressLines(club),
    club.club_phone ? `Phone: ${club.club_phone}` : "",
    club.club_email ? `Email: ${club.club_email}` : ""
  ].filter(Boolean);
}

function renderLayout(input: {
  clubName: string;
  headline: string;
  intro: string;
  sections: EmailSection[];
  cta?: { label: string; url: string };
  footerLines?: string[];
}) {
  const textParts = [
    input.headline,
    "",
    input.intro,
    ...input.sections.flatMap((section) => ["", `${section.title}:`, ...section.lines.map((line) => `- ${line}`)]),
    ...(input.cta ? ["", `${input.cta.label}: ${input.cta.url}`] : []),
    "",
    ...(input.footerLines || []),
    input.clubName
  ];
  const sectionHtml = input.sections.map((section) => `
      <div style="margin-top:24px">
        <div style="font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#66736a;margin-bottom:8px">${escapeHtml(section.title)}</div>
        ${section.lines.map((line) => `<p style="margin:5px 0;line-height:1.55;color:#243328">${escapeHtml(line)}</p>`).join("")}
      </div>`).join("");
  const footerHtml = (input.footerLines || []).map((line) => `<p style="margin:4px 0;color:#66736a;font-size:13px;line-height:1.5">${escapeHtml(line)}</p>`).join("");
  const html = `<!doctype html>
<html><body style="margin:0;padding:0;background:#f7f4ec;font-family:Inter,Arial,sans-serif;color:#102016">
  <div style="max-width:620px;margin:0 auto;padding:32px 18px">
    <div style="background:#102016;color:#f7f4ec;border-radius:24px 24px 0 0;padding:30px 34px">
      <div style="color:#d9f24f;font-size:11px;font-weight:800;letter-spacing:.18em;text-transform:uppercase">${escapeHtml(input.clubName)}</div>
      <h1 style="font-family:Georgia,serif;font-size:32px;line-height:1.08;margin:14px 0 8px;font-weight:500">${escapeHtml(input.headline)}</h1>
      <p style="margin:0;color:#cbd5c8;line-height:1.55">${escapeHtml(input.intro)}</p>
    </div>
    <div style="background:#fffdf8;border:1px solid #e8e4d7;border-top:0;border-radius:0 0 24px 24px;padding:28px 34px">
      ${sectionHtml}
      ${input.cta ? `<a href="${input.cta.url}" style="display:inline-block;background:#143c26;color:#f7f4ec;text-decoration:none;border-radius:999px;padding:13px 22px;font-weight:700;margin-top:26px">${escapeHtml(input.cta.label)}</a>` : ""}
      <div style="margin-top:28px;padding-top:18px;border-top:1px solid #e8e4d7">${footerHtml}</div>
    </div>
  </div>
</body></html>`;
  return { text: textParts.filter((line) => line !== "").join("\n"), html };
}

async function recordDelivery(emailId: string, input: { status: "sent" | "failed"; provider: string; providerMessageId?: string | null; error?: string }) {
  await query(
    `UPDATE transactional_emails SET status=$2, provider=$3, provider_message_id=$4, error=$5, attempts=attempts+1,
       sent_at=CASE WHEN $2='sent' THEN now() ELSE sent_at END, updated_at=now()
     WHERE id=$1`,
    [emailId, input.status, input.provider, input.providerMessageId || null, input.error || ""]
  );
}

function emailListEnv(name: "TRANSACTIONAL_EMAIL_REDIRECT_TO" | "TRANSACTIONAL_EMAIL_ALLOWED_RECIPIENTS") {
  const raw = (process.env[name] || "").trim();
  if (!raw) return { configured: false, emails: [] as string[] };
  return {
    configured: true,
    emails: raw.split(/[,\s]+/).map((value) => value.trim().toLowerCase()).filter((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
  };
}

function deliveryControl(recipient: string) {
  const redirect = emailListEnv("TRANSACTIONAL_EMAIL_REDIRECT_TO");
  if (redirect.configured) {
    if (!redirect.emails.length) return { blocked: true, reason: "TRANSACTIONAL_EMAIL_REDIRECT_TO does not contain a valid email address", to: [] as string[], redirected: false };
    return { blocked: false, reason: "", to: redirect.emails, redirected: true };
  }
  const allowed = emailListEnv("TRANSACTIONAL_EMAIL_ALLOWED_RECIPIENTS");
  if (allowed.configured) {
    if (!allowed.emails.length) return { blocked: true, reason: "TRANSACTIONAL_EMAIL_ALLOWED_RECIPIENTS does not contain a valid email address", to: [] as string[], redirected: false };
    if (!allowed.emails.includes(recipient.toLowerCase())) return { blocked: true, reason: "recipient is not in TRANSACTIONAL_EMAIL_ALLOWED_RECIPIENTS", to: [] as string[], redirected: false };
  }
  return { blocked: false, reason: "", to: [recipient], redirected: false };
}

function htmlWithTestNotice(html: string, notice: string) {
  const banner = `<div style="background:#fff3cd;color:#593c00;padding:12px 16px;font-family:Arial,sans-serif;font-size:14px;line-height:1.4">${escapeHtml(notice)}</div>`;
  return /<body[^>]*>/i.test(html) ? html.replace(/<body[^>]*>/i, (match) => `${match}${banner}`) : `${banner}${html}`;
}

async function deliverEmail(row: StoredEmailRow) {
  const provider = configuredProvider();
  const delivery = deliveryControl(row.recipient);
  if (delivery.blocked) {
    await recordDelivery(row.id, { status: "failed", provider, error: `Transactional email blocked by recipient restrictions: ${delivery.reason}` });
    return;
  }
  const notice = delivery.redirected ? `Courtier test copy. Intended recipient: ${row.recipient}` : "";
  const subject = delivery.redirected ? `[test copy] ${row.subject}` : row.subject;
  const textBody = notice ? `${notice}\n\n${row.text_body}` : row.text_body;
  const htmlBody = notice ? htmlWithTestNotice(row.html_body, notice) : row.html_body;
  if (provider === "log") {
    console.info(`transactional_email_log template=${row.template} recipient=${delivery.to.join(",")} subject=${JSON.stringify(subject)}`);
    await recordDelivery(row.id, { status: "sent", provider, providerMessageId: `log:${row.id}` });
    return;
  }
  if (provider !== "resend") {
    await recordDelivery(row.id, { status: "failed", provider, error: "Transactional email is not configured. Set RESEND_API_KEY and TRANSACTIONAL_EMAIL_FROM, or TRANSACTIONAL_EMAIL_PROVIDER=log in development." });
    return;
  }
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.TRANSACTIONAL_EMAIL_FROM;
  if (!apiKey || !from) {
    await recordDelivery(row.id, { status: "failed", provider, error: "RESEND_API_KEY and TRANSACTIONAL_EMAIL_FROM are required" });
    return;
  }
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json", "user-agent": "courtier/1.0" },
      body: JSON.stringify({
        from,
        to: delivery.to,
        subject,
        text: textBody,
        html: htmlBody,
        ...(row.reply_to ? { reply_to: [row.reply_to] } : {})
      })
    });
    const body = await response.json().catch(() => ({})) as { id?: string; message?: string; error?: string };
    if (!response.ok) {
      await recordDelivery(row.id, { status: "failed", provider, error: body.message || body.error || `Resend rejected the email (${response.status})` });
      return;
    }
    await recordDelivery(row.id, { status: "sent", provider, providerMessageId: body.id || null });
  } catch (error) {
    await recordDelivery(row.id, { status: "failed", provider, error: error instanceof Error ? error.message : "Email delivery failed" });
  }
}

async function sendRenderedEmail(input: {
  clubId: string;
  recipient: string | null | undefined;
  template: EmailTemplate;
  audience: "customer" | "staff";
  dedupeKey: string;
  rendered: RenderedEmail;
  orderId?: string | null;
  courtEventId?: string | null;
  paymentId?: string | null;
  contactMessageId?: string | null;
  tourLeadId?: string | null;
}) {
  const recipient = (input.recipient || "").trim().toLowerCase();
  if (!recipient) return { skipped: true };
  const inserted = await query<StoredEmailRow>(
    `INSERT INTO transactional_emails(
       club_id,order_id,court_event_id,payment_id,contact_message_id,tour_lead_id,recipient,template,audience,reply_to,dedupe_key,subject,text_body,html_body
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     ON CONFLICT (dedupe_key) DO UPDATE SET
       status='queued', error='', provider_message_id=NULL, subject=excluded.subject,
       text_body=excluded.text_body, html_body=excluded.html_body, reply_to=excluded.reply_to, updated_at=now()
     WHERE transactional_emails.status='failed'
     RETURNING *`,
    [
      input.clubId,
      input.orderId || null,
      input.courtEventId || null,
      input.paymentId || null,
      input.contactMessageId || null,
      input.tourLeadId || null,
      recipient,
      input.template,
      input.audience,
      input.rendered.replyTo || null,
      input.dedupeKey,
      input.rendered.subject,
      input.rendered.text,
      input.rendered.html
    ]
  );
  const row = inserted.rows[0];
  if (!row) return { duplicate: true };
  await deliverEmail(row);
  return { duplicate: false, id: row.id };
}

async function staffRecipients(clubId: string, clubEmail: string | null) {
  if (clubEmail) return [clubEmail.toLowerCase()];
  const rows = await many<{ email: string }>(
    `SELECT u.email FROM club_memberships m JOIN users u ON u.id=m.user_id
     WHERE m.club_id=$1 AND m.role IN ('owner','front_desk')
     ORDER BY CASE WHEN m.role='owner' THEN 0 ELSE 1 END, u.email LIMIT 5`,
    [clubId]
  );
  return rows.map((row) => row.email.toLowerCase());
}

async function sendStaffRenderedEmail(input: Omit<Parameters<typeof sendRenderedEmail>[0], "recipient" | "audience"> & { clubEmail: string | null }) {
  const recipients = await staffRecipients(input.clubId, input.clubEmail);
  for (const recipient of recipients) {
    await sendRenderedEmail({
      ...input,
      audience: "staff",
      recipient,
      dedupeKey: `${input.dedupeKey}:${recipient}`
    });
  }
}

function safely(label: string, work: () => Promise<unknown>) {
  return work().catch((error) => {
    console.error(label, error instanceof Error ? error.message : error);
  });
}

/* Shop emails */

type OrderEmailOrder = ClubFields & {
  id: string;
  club_id: string;
  customer_name: string;
  customer_email: string;
  status: string;
  payment_method: string;
  total_cents: number;
  currency: string;
  pickup_instructions: string;
  pickup_token_ciphertext: string | null;
  cancel_reason: string | null;
  created_at: Date | string;
};

type EmailItem = {
  product_name_snapshot: string;
  variant_name_snapshot: string;
  quantity: number;
  unit_price_cents: number;
};

async function loadOrderForEmail(orderId: string) {
  const order = await one<OrderEmailOrder>(
    `SELECT o.*, c.name AS club_name, c.contact_email AS club_email, c.phone AS club_phone, c.timezone,
            c.address_line1, c.city, c.region, c.postal_code
     FROM product_orders o JOIN clubs c ON c.id=o.club_id WHERE o.id=$1`,
    [orderId]
  );
  if (!order) throw new Error("Order not found");
  const items = await many<EmailItem>(
    "SELECT product_name_snapshot,variant_name_snapshot,quantity,unit_price_cents FROM product_order_items WHERE order_id=$1 ORDER BY product_name_snapshot,variant_name_snapshot",
    [orderId]
  );
  return { order, items };
}

function orderItemLines(order: OrderEmailOrder, items: EmailItem[]) {
  return items.map((item) => {
    const label = `${item.quantity} × ${item.product_name_snapshot}${item.variant_name_snapshot ? ` — ${item.variant_name_snapshot}` : ""}`;
    return `${label} — ${formatMoney(item.unit_price_cents * item.quantity, order.currency)}`;
  });
}

function renderOrderEmail(template: "order_confirmation" | "ready_for_pickup" | "staff_order_received" | "order_cancelled", order: OrderEmailOrder, items: EmailItem[]) {
  const pickupToken = decryptPickupToken(order.pickup_token_ciphertext);
  const orderUrl = pickupToken ? `${appBaseUrl()}/order/${pickupToken}` : "";
  const name = firstName(order.customer_name);
  const payment = order.payment_method === "stripe" ? "Card payment online" : "Pay at pickup";
  const commonSections: EmailSection[] = [
    { title: "Order", lines: [...orderItemLines(order, items), `Total: ${formatMoney(order.total_cents, order.currency)}`, `Payment: ${payment}`] },
    { title: "Pickup", lines: [order.pickup_instructions || "Pick up at the front desk.", ...addressLines(order)] }
  ];
  let subject: string;
  let headline: string;
  let intro: string;
  let sections = commonSections;
  if (template === "ready_for_pickup") {
    subject = `Your ${order.club_name} order is ready for pickup`;
    headline = "Your order is ready.";
    intro = `Hi ${name}, your ${order.club_name} order is ready at the front desk.`;
  } else if (template === "staff_order_received") {
    subject = `New shop order — ${order.customer_name}`;
    headline = "New shop order received.";
    intro = `${order.customer_name} placed a ${formatMoney(order.total_cents, order.currency)} order.`;
    sections = [...commonSections, { title: "Customer", lines: [order.customer_name, order.customer_email] }];
  } else if (template === "order_cancelled") {
    subject = `Your ${order.club_name} order was cancelled`;
    headline = "Your order was cancelled.";
    intro = `Hi ${name}, your ${order.club_name} order has been cancelled${order.cancel_reason ? `: ${order.cancel_reason}` : "."}`;
  } else {
    subject = `Order received at ${order.club_name}`;
    headline = "We received your order.";
    intro = `Hi ${name}, thanks for your ${order.club_name} order. We are holding your items for pickup.`;
  }
  const rendered = renderLayout({
    clubName: order.club_name,
    headline,
    intro,
    sections,
    cta: orderUrl && template !== "staff_order_received" && template !== "order_cancelled" ? { label: "View secure order link", url: orderUrl } : undefined,
    footerLines: clubFooterLines(order)
  });
  return { ...rendered, subject, replyTo: template === "staff_order_received" ? order.customer_email : order.club_email };
}

async function sendOrderEmail(orderId: string, template: "order_confirmation" | "ready_for_pickup" | "order_cancelled") {
  const { order, items } = await loadOrderForEmail(orderId);
  const rendered = renderOrderEmail(template, order, items);
  return sendRenderedEmail({
    clubId: order.club_id,
    orderId: order.id,
    recipient: order.customer_email,
    template,
    audience: "customer",
    dedupeKey: `order:${order.id}:${template}`,
    rendered
  });
}

async function sendStaffOrderReceivedEmail(orderId: string) {
  const { order, items } = await loadOrderForEmail(orderId);
  const rendered = renderOrderEmail("staff_order_received", order, items);
  await sendStaffRenderedEmail({
    clubId: order.club_id,
    orderId: order.id,
    clubEmail: order.club_email,
    template: "staff_order_received",
    dedupeKey: `order:${order.id}:staff_order_received`,
    rendered
  });
}

export async function sendOrderConfirmationEmail(orderId: string) {
  return sendOrderEmail(orderId, "order_confirmation");
}

export async function sendOrderReadyForPickupEmail(orderId: string) {
  return sendOrderEmail(orderId, "ready_for_pickup");
}

export async function safelySendOrderConfirmationEmail(orderId: string) {
  return safely("order_confirmation_email_failed", () => sendOrderConfirmationEmail(orderId));
}

export async function safelySendOrderReadyForPickupEmail(orderId: string) {
  return safely("ready_for_pickup_email_failed", () => sendOrderReadyForPickupEmail(orderId));
}

export async function safelySendOrderPlacedEmails(orderId: string) {
  return safely("order_placed_emails_failed", async () => {
    await sendOrderConfirmationEmail(orderId);
    await sendStaffOrderReceivedEmail(orderId);
  });
}

export async function safelySendOrderCancelledEmail(orderId: string) {
  return safely("order_cancelled_email_failed", () => sendOrderEmail(orderId, "order_cancelled"));
}

/* Booking emails */

type BookingEmailRow = ClubFields & {
  id: string;
  club_id: string;
  event_type: string;
  event_status: string;
  starts_at: Date | string;
  ends_at: Date | string;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  quoted_total_cents: number | null;
  currency: string;
  cancellation_reason: string | null;
  cancellation_token_ciphertext: string | null;
  court_name: string;
  paid_cents: number | string | null;
};

async function loadBookingForEmail(eventId: string) {
  return one<BookingEmailRow>(
    `SELECT e.*, ct.name AS court_name, c.name AS club_name, c.contact_email AS club_email, c.phone AS club_phone, c.timezone,
            c.address_line1, c.city, c.region, c.postal_code,
            COALESCE((SELECT sum(CASE WHEN p.status IN ('succeeded','partially_refunded','refunded') THEN p.amount_cents-p.refunded_amount_cents ELSE 0 END) FROM payments p WHERE p.court_event_id=e.id),0) AS paid_cents
     FROM court_events e JOIN courts ct ON ct.id=e.court_id JOIN clubs c ON c.id=e.club_id
     WHERE e.id=$1`,
    [eventId]
  );
}

function bookingWhen(row: BookingEmailRow) {
  const start = utcToClub(row.starts_at, row.timezone);
  const end = utcToClub(row.ends_at, row.timezone);
  return { date: start.dateDisplay, time: `${start.time12}–${end.time12}` };
}

function renderBookingEmail(template: EmailTemplate, row: BookingEmailRow) {
  const name = firstName(row.customer_name);
  const when = bookingWhen(row);
  const paid = Number(row.paid_cents || 0);
  const total = row.quoted_total_cents || 0;
  const paymentStatus = total <= 0 ? "No payment due" : paid >= total ? "Paid" : paid > 0 ? `Partially paid — ${formatMoney(paid, row.currency)} of ${formatMoney(total, row.currency)}` : "Payment due at the club";
  const details = [
    `Court: ${row.court_name}`,
    `Date: ${when.date}`,
    `Time: ${when.time}`,
    `Total: ${formatMoney(total, row.currency)}`,
    `Payment: ${paymentStatus}`
  ];
  if (row.cancellation_reason) details.push(`Reason: ${row.cancellation_reason}`);
  const customerLines = [row.customer_name || "", row.customer_email || "", row.customer_phone || ""].filter(Boolean);
  const isStaff = template.startsWith("staff_");
  let subject = "";
  let headline = "";
  let intro = "";
  if (template === "booking_confirmation") {
    subject = `Court reservation confirmed — ${row.club_name}`;
    headline = "Your court is reserved.";
    intro = `Hi ${name}, your ${row.club_name} court reservation is confirmed.`;
  } else if (template === "staff_booking_confirmation") {
    subject = `New court booking — ${row.customer_name || "guest"}`;
    headline = "New court booking.";
    intro = `${row.customer_name || "A guest"} confirmed a court reservation.`;
  } else if (template === "booking_created_by_club") {
    subject = `Court reservation created — ${row.club_name}`;
    headline = "Your reservation is on the calendar.";
    intro = `Hi ${name}, ${row.club_name} created this court reservation for you.`;
  } else if (template === "booking_rescheduled") {
    subject = `Court reservation updated — ${row.club_name}`;
    headline = "Your reservation time changed.";
    intro = `Hi ${name}, your ${row.club_name} reservation has been moved to the time below.`;
  } else if (template === "booking_cancelled_by_club") {
    subject = `Court reservation cancelled — ${row.club_name}`;
    headline = "Your reservation was cancelled.";
    intro = `Hi ${name}, ${row.club_name} cancelled this court reservation.`;
  } else if (template === "booking_cancellation_confirmed") {
    subject = `Cancellation confirmed — ${row.club_name}`;
    headline = "Your reservation is cancelled.";
    intro = `Hi ${name}, your ${row.club_name} court reservation has been cancelled and the court is released.`;
  } else if (template === "staff_booking_cancelled") {
    subject = `Booking cancelled — ${row.customer_name || "guest"}`;
    headline = "A booking was cancelled.";
    intro = `${row.customer_name || "A guest"} cancellation is complete and the court is released.`;
  } else if (template === "booking_cancellation_requested") {
    subject = `Cancellation request received — ${row.club_name}`;
    headline = "We received your request.";
    intro = `Hi ${name}, your cancellation request is with the club team. Your reservation remains active until the club approves it.`;
  } else {
    subject = `Cancellation requested — ${row.customer_name || "guest"}`;
    headline = "Cancellation approval needed.";
    intro = `${row.customer_name || "A guest"} requested cancellation inside the cutoff window. The court remains blocked until staff cancel the reservation.`;
  }
  const sections: EmailSection[] = [{ title: "Reservation", lines: details }];
  if (isStaff) sections.push({ title: "Customer", lines: customerLines });
  const token = decryptPickupToken(row.cancellation_token_ciphertext);
  const bookingUrl = token ? `${appBaseUrl()}/booking/${token}` : "";
  const rendered = renderLayout({
    clubName: row.club_name,
    headline,
    intro,
    sections,
    cta: !isStaff && bookingUrl && template !== "booking_cancellation_confirmed" && template !== "booking_cancelled_by_club" ? { label: "Manage reservation", url: bookingUrl } : undefined,
    footerLines: clubFooterLines(row)
  });
  return { ...rendered, subject, replyTo: isStaff ? row.customer_email : row.club_email };
}

async function sendBookingEmail(eventId: string, template: EmailTemplate) {
  const row = await loadBookingForEmail(eventId);
  if (!row || row.event_type !== "reservation") return { skipped: true };
  const rendered = renderBookingEmail(template, row);
  if (template.startsWith("staff_")) {
    await sendStaffRenderedEmail({
      clubId: row.club_id,
      courtEventId: row.id,
      clubEmail: row.club_email,
      template,
      dedupeKey: `booking:${row.id}:${template}`,
      rendered
    });
    return { skipped: false };
  }
  return sendRenderedEmail({
    clubId: row.club_id,
    courtEventId: row.id,
    recipient: row.customer_email,
    template,
    audience: "customer",
    dedupeKey: `booking:${row.id}:${template}`,
    rendered
  });
}

export async function safelySendBookingConfirmationEmails(eventId: string) {
  return safely("booking_confirmation_emails_failed", async () => {
    await sendBookingEmail(eventId, "booking_confirmation");
    await sendBookingEmail(eventId, "staff_booking_confirmation");
  });
}

export async function safelySendBookingCreatedByClubEmail(eventId: string) {
  return safely("booking_created_by_club_email_failed", () => sendBookingEmail(eventId, "booking_created_by_club"));
}

export async function safelySendBookingRescheduledEmail(eventId: string) {
  return safely("booking_rescheduled_email_failed", () => sendBookingEmail(eventId, "booking_rescheduled"));
}

export async function safelySendBookingCancelledByClubEmail(eventId: string) {
  return safely("booking_cancelled_by_club_email_failed", () => sendBookingEmail(eventId, "booking_cancelled_by_club"));
}

export async function safelySendGuestCancellationEmails(eventId: string, requested: boolean) {
  return safely("guest_cancellation_emails_failed", async () => {
    await sendBookingEmail(eventId, requested ? "booking_cancellation_requested" : "booking_cancellation_confirmed");
    await sendBookingEmail(eventId, requested ? "staff_cancellation_requested" : "staff_booking_cancelled");
  });
}

/* Payment and refund emails */

type PaymentEmailRow = ClubFields & {
  id: string;
  club_id: string;
  amount_cents: number;
  refunded_amount_cents: number;
  currency: string;
  method: string;
  customer_name: string | null;
  customer_email: string | null;
  court_event_id: string | null;
  related_order_id: string | null;
  court_name: string | null;
  starts_at: Date | string | null;
  ends_at: Date | string | null;
};

async function loadPaymentForEmail(paymentId: string) {
  return one<PaymentEmailRow>(
    `SELECT p.*, c.name AS club_name, c.contact_email AS club_email, c.phone AS club_phone, c.timezone,
            c.address_line1, c.city, c.region, c.postal_code,
            COALESCE(e.customer_name,o.customer_name) AS customer_name,
            COALESCE(e.customer_email,o.customer_email) AS customer_email,
            o.id AS related_order_id, ct.name AS court_name, e.starts_at, e.ends_at
     FROM payments p JOIN clubs c ON c.id=p.club_id
     LEFT JOIN court_events e ON e.id=p.court_event_id
     LEFT JOIN courts ct ON ct.id=e.court_id
     LEFT JOIN product_orders o ON o.id=p.product_order_id
     WHERE p.id=$1`,
    [paymentId]
  );
}

function renderPaymentEmail(template: "payment_receipt" | "refund_receipt", row: PaymentEmailRow, amountCents?: number) {
  const amount = amountCents ?? (template === "refund_receipt" ? row.refunded_amount_cents : row.amount_cents);
  const forLine = row.court_name && row.starts_at && row.ends_at
    ? `Court reservation: ${row.court_name}, ${utcToClub(row.starts_at, row.timezone).dateDisplay} ${utcToClub(row.starts_at, row.timezone).time12}–${utcToClub(row.ends_at, row.timezone).time12}`
    : row.related_order_id ? "Pro shop order" : "Club payment";
  const refund = template === "refund_receipt";
  const subject = refund ? `Refund receipt — ${row.club_name}` : `Payment receipt — ${row.club_name}`;
  const headline = refund ? "Your refund was processed." : "Thanks — payment received.";
  const intro = refund
    ? `Hi ${firstName(row.customer_name)}, ${row.club_name} processed a refund for your payment.`
    : `Hi ${firstName(row.customer_name)}, ${row.club_name} received your payment.`;
  const rendered = renderLayout({
    clubName: row.club_name,
    headline,
    intro,
    sections: [{ title: refund ? "Refund" : "Payment", lines: [
      `${refund ? "Refunded" : "Amount"}: ${formatMoney(amount, row.currency)}`,
      `Method: ${row.method === "stripe" ? "Card" : row.method.replaceAll("_", " ")}`,
      forLine
    ] }],
    footerLines: clubFooterLines(row)
  });
  return { ...rendered, subject, replyTo: row.club_email };
}

async function sendPaymentEmail(paymentId: string, template: "payment_receipt" | "refund_receipt", amountCents?: number) {
  const row = await loadPaymentForEmail(paymentId);
  if (!row) return { skipped: true };
  return sendRenderedEmail({
    clubId: row.club_id,
    paymentId: row.id,
    courtEventId: row.court_event_id,
    orderId: row.related_order_id,
    recipient: row.customer_email,
    template,
    audience: "customer",
    dedupeKey: `payment:${row.id}:${template}${template === "refund_receipt" ? `:${amountCents || row.refunded_amount_cents}:${row.refunded_amount_cents}` : ""}`,
    rendered: renderPaymentEmail(template, row, amountCents)
  });
}

export async function safelySendPaymentReceiptEmail(paymentId: string) {
  return safely("payment_receipt_email_failed", () => sendPaymentEmail(paymentId, "payment_receipt"));
}

export async function safelySendRefundReceiptEmail(paymentId: string, amountCents: number) {
  return safely("refund_receipt_email_failed", () => sendPaymentEmail(paymentId, "refund_receipt", amountCents));
}

/* Contact and tour lead emails */

type ContactEmailRow = ClubFields & {
  id: string;
  club_id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string | null;
  message: string;
};

async function sendContactEmails(messageId: string) {
  const row = await one<ContactEmailRow>(
    `SELECT m.*, c.name AS club_name, c.contact_email AS club_email, c.phone AS club_phone, c.timezone,
            c.address_line1, c.city, c.region, c.postal_code
     FROM contact_messages m JOIN clubs c ON c.id=m.club_id WHERE m.id=$1`,
    [messageId]
  );
  if (!row) return;
  const customerRendered = renderLayout({
    clubName: row.club_name,
    headline: "We received your message.",
    intro: `Hi ${firstName(row.name)}, thanks for contacting ${row.club_name}. The club team will reply as soon as they can.`,
    sections: [{ title: "Your message", lines: [row.subject ? `Subject: ${row.subject}` : "General inquiry", row.message] }],
    footerLines: clubFooterLines(row)
  });
  await sendRenderedEmail({
    clubId: row.club_id,
    contactMessageId: row.id,
    recipient: row.email,
    template: "contact_message_confirmation",
    audience: "customer",
    dedupeKey: `contact:${row.id}:confirmation`,
    rendered: { ...customerRendered, subject: `We received your message — ${row.club_name}`, replyTo: row.club_email }
  });
  const staffRendered = renderLayout({
    clubName: row.club_name,
    headline: "New website message.",
    intro: `${row.name} sent a message through the website.`,
    sections: [
      { title: "Contact", lines: [row.name, row.email, row.phone || "No phone provided"] },
      { title: "Message", lines: [row.subject ? `Subject: ${row.subject}` : "General inquiry", row.message] }
    ],
    footerLines: [`Reply directly to this email to respond to ${row.name}.`]
  });
  await sendStaffRenderedEmail({
    clubId: row.club_id,
    contactMessageId: row.id,
    clubEmail: row.club_email,
    template: "staff_contact_message",
    dedupeKey: `contact:${row.id}:staff`,
    rendered: { ...staffRendered, subject: `Website message — ${row.name}`, replyTo: row.email }
  });
}

export async function safelySendContactMessageEmails(messageId: string) {
  return safely("contact_message_emails_failed", () => sendContactEmails(messageId));
}

type TourLeadEmailRow = ClubFields & {
  id: string;
  club_id: string;
  name: string;
  email: string;
  phone: string | null;
  preferred_windows: string[];
  household_interest: string[];
  preferred_reply: string;
  notes: string;
};

function labelList(values: string[]) {
  return values.length ? values.map((value) => value.replaceAll("_", " ")).join(", ") : "Not specified";
}

async function sendTourLeadEmails(leadId: string) {
  const row = await one<TourLeadEmailRow>(
    `SELECT l.*, c.name AS club_name, c.contact_email AS club_email, c.phone AS club_phone, c.timezone,
            c.address_line1, c.city, c.region, c.postal_code
     FROM tour_leads l JOIN clubs c ON c.id=l.club_id WHERE l.id=$1`,
    [leadId]
  );
  if (!row) return;
  const details = [
    `Preferred tour times: ${labelList(row.preferred_windows || [])}`,
    `Interests: ${labelList(row.household_interest || [])}`,
    `Preferred reply: ${row.preferred_reply}`,
    row.notes ? `Notes: ${row.notes}` : ""
  ].filter(Boolean);
  const customerRendered = renderLayout({
    clubName: row.club_name,
    headline: "Your tour request is in.",
    intro: `Hi ${firstName(row.name)}, thanks for your interest in ${row.club_name}. The club team will follow up to arrange your visit.`,
    sections: [{ title: "Request", lines: details }],
    footerLines: clubFooterLines(row)
  });
  await sendRenderedEmail({
    clubId: row.club_id,
    tourLeadId: row.id,
    recipient: row.email,
    template: "tour_lead_confirmation",
    audience: "customer",
    dedupeKey: `tour:${row.id}:confirmation`,
    rendered: { ...customerRendered, subject: `Tour request received — ${row.club_name}`, replyTo: row.club_email }
  });
  const staffRendered = renderLayout({
    clubName: row.club_name,
    headline: "New tour lead.",
    intro: `${row.name} requested a club tour.`,
    sections: [
      { title: "Contact", lines: [row.name, row.email, row.phone || "No phone provided"] },
      { title: "Request", lines: details }
    ],
    footerLines: [`Reply directly to this email to respond to ${row.name}.`]
  });
  await sendStaffRenderedEmail({
    clubId: row.club_id,
    tourLeadId: row.id,
    clubEmail: row.club_email,
    template: "staff_tour_lead",
    dedupeKey: `tour:${row.id}:staff`,
    rendered: { ...staffRendered, subject: `Tour lead — ${row.name}`, replyTo: row.email }
  });
}

export async function safelySendTourLeadEmails(leadId: string) {
  return safely("tour_lead_emails_failed", () => sendTourLeadEmails(leadId));
}
