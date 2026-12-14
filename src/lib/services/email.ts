import { many, one, query } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { decryptPickupToken } from "@/lib/secure-tokens";

export type OrderEmailTemplate = "order_confirmation" | "ready_for_pickup";

type OrderEmailOrder = {
  id: string;
  club_id: string;
  customer_name: string;
  customer_email: string;
  status: string;
  total_cents: number;
  currency: string;
  pickup_instructions: string;
  pickup_token_ciphertext: string | null;
  created_at: Date | string;
  club_name: string;
  club_email: string | null;
  club_phone: string | null;
  address_line1: string | null;
  city: string | null;
  region: string | null;
  postal_code: string | null;
};

export type TransactionalEmailRow = {
  id: string;
  club_id: string;
  order_id: string | null;
  recipient: string;
  template: OrderEmailTemplate;
  subject: string;
  status: "queued" | "sent" | "failed";
  provider: string;
  provider_message_id: string | null;
  error: string;
  attempts: number;
  sent_at: Date | string | null;
  created_at: Date | string;
};

type EmailItem = {
  product_name_snapshot: string;
  variant_name_snapshot: string;
  quantity: number;
  unit_price_cents: number;
};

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

async function loadOrderForEmail(orderId: string) {
  const order = await one<OrderEmailOrder>(
    `SELECT o.*, c.name AS club_name, c.contact_email AS club_email, c.phone AS club_phone,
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

function renderEmail(template: OrderEmailTemplate, order: OrderEmailOrder, items: EmailItem[]) {
  const customerFirstName = order.customer_name.trim().split(/\s+/)[0] || "there";
  const pickupToken = decryptPickupToken(order.pickup_token_ciphertext);
  const orderUrl = pickupToken ? `${appBaseUrl()}/order/${pickupToken}` : "";
  const isReady = template === "ready_for_pickup";
  const subject = isReady ? `Your ${order.club_name} order is ready for pickup` : `Order received at ${order.club_name}`;
  const headline = isReady ? "Your order is ready." : "We received your order.";
  const intro = isReady
    ? `Hi ${customerFirstName}, your ${order.club_name} order is ready at the front desk.`
    : `Hi ${customerFirstName}, thanks for your ${order.club_name} order. We are holding your items for pickup.`;
  const itemLines = items.map((item) => {
    const label = `${item.quantity} × ${item.product_name_snapshot}${item.variant_name_snapshot ? ` — ${item.variant_name_snapshot}` : ""}`;
    return `${label} — ${formatMoney(item.unit_price_cents * item.quantity, order.currency)}`;
  });
  const address = [order.address_line1, [order.city, order.region, order.postal_code].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const text = [
    headline,
    "",
    intro,
    "",
    "Items:",
    ...itemLines.map((line) => `- ${line}`),
    `Total: ${formatMoney(order.total_cents, order.currency)}`,
    "",
    `Pickup: ${order.pickup_instructions || "Pick up at the front desk."}`,
    address ? `Location: ${address}` : "",
    order.club_phone ? `Phone: ${order.club_phone}` : "",
    orderUrl ? `Secure order link: ${orderUrl}` : "Bring your confirmation email or give your name at the front desk.",
    "",
    `${order.club_name}`
  ].filter((line) => line !== "").join("\n");

  const itemRows = items.map((item) => {
    const name = escapeHtml(item.product_name_snapshot);
    const variant = item.variant_name_snapshot ? `<div style="color:#66736a;font-size:13px;margin-top:2px">${escapeHtml(item.variant_name_snapshot)}</div>` : "";
    return `<tr>
      <td style="padding:12px 0;border-bottom:1px solid #e8e4d7"><strong>${item.quantity} × ${name}</strong>${variant}</td>
      <td style="padding:12px 0;border-bottom:1px solid #e8e4d7;text-align:right;white-space:nowrap">${formatMoney(item.unit_price_cents * item.quantity, order.currency)}</td>
    </tr>`;
  }).join("");
  const html = `<!doctype html>
<html><body style="margin:0;padding:0;background:#f7f4ec;font-family:Inter,Arial,sans-serif;color:#102016">
  <div style="max-width:620px;margin:0 auto;padding:32px 18px">
    <div style="background:#102016;color:#f7f4ec;border-radius:24px 24px 0 0;padding:30px 34px">
      <div style="color:#d9f24f;font-size:11px;font-weight:800;letter-spacing:.18em;text-transform:uppercase">${escapeHtml(order.club_name)}</div>
      <h1 style="font-family:Georgia,serif;font-size:34px;line-height:1.05;margin:14px 0 8px;font-weight:500">${headline}</h1>
      <p style="margin:0;color:#cbd5c8;line-height:1.55">${escapeHtml(intro)}</p>
    </div>
    <div style="background:#fffdf8;border:1px solid #e8e4d7;border-top:0;border-radius:0 0 24px 24px;padding:30px 34px">
      <table role="presentation" style="width:100%;border-collapse:collapse;font-size:15px">${itemRows}</table>
      <div style="display:flex;justify-content:space-between;margin-top:18px;font-size:18px"><strong>Total</strong><strong>${formatMoney(order.total_cents, order.currency)}</strong></div>
      <div style="background:#f1ecdf;border-radius:16px;padding:18px;margin-top:24px">
        <div style="font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#66736a;margin-bottom:7px">Pickup</div>
        <p style="margin:0;line-height:1.55">${escapeHtml(order.pickup_instructions || "Pick up at the front desk.")}</p>
        ${address ? `<p style="margin:8px 0 0;color:#66736a;font-size:14px">${escapeHtml(address)}</p>` : ""}
      </div>
      ${orderUrl ? `<a href="${orderUrl}" style="display:inline-block;background:#143c26;color:#f7f4ec;text-decoration:none;border-radius:999px;padding:13px 22px;font-weight:700;margin-top:24px">View secure order link</a>` : `<p style="margin:24px 0 0;color:#66736a">Bring your confirmation email or give your name at the front desk.</p>`}
      <p style="margin:28px 0 0;color:#66736a;font-size:13px;line-height:1.55">Questions? Contact ${escapeHtml(order.club_email || order.club_phone || order.club_name)}.</p>
    </div>
  </div>
</body></html>`;
  return { subject, text, html };
}

async function recordDelivery(emailId: string, input: { status: "sent" | "failed"; provider: string; providerMessageId?: string | null; error?: string }) {
  await query(
    `UPDATE transactional_emails SET status=$2, provider=$3, provider_message_id=$4, error=$5, attempts=attempts+1,
       sent_at=CASE WHEN $2='sent' THEN now() ELSE sent_at END, updated_at=now()
     WHERE id=$1`,
    [emailId, input.status, input.provider, input.providerMessageId || null, input.error || ""]
  );
}

async function deliverEmail(row: TransactionalEmailRow & { text_body: string; html_body: string }) {
  const provider = configuredProvider();
  if (provider === "log") {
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
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to: [row.recipient], subject: row.subject, text: row.text_body, html: row.html_body })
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

async function sendOrderEmail(orderId: string, template: OrderEmailTemplate) {
  const { order, items } = await loadOrderForEmail(orderId);
  const rendered = renderEmail(template, order, items);
  const inserted = await query<TransactionalEmailRow & { text_body: string; html_body: string }>(
    `INSERT INTO transactional_emails(club_id,order_id,recipient,template,subject,text_body,html_body)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (order_id,template) DO UPDATE SET
       status='queued', error='', provider_message_id=NULL, subject=excluded.subject,
       text_body=excluded.text_body, html_body=excluded.html_body, updated_at=now()
     WHERE transactional_emails.status='failed'
     RETURNING *`,
    [order.club_id, order.id, order.customer_email, template, rendered.subject, rendered.text, rendered.html]
  );
  const row = inserted.rows[0];
  if (!row) return { duplicate: true };
  await deliverEmail(row);
  return { duplicate: false, id: row.id };
}

export async function sendOrderConfirmationEmail(orderId: string) {
  return sendOrderEmail(orderId, "order_confirmation");
}

export async function sendOrderReadyForPickupEmail(orderId: string) {
  return sendOrderEmail(orderId, "ready_for_pickup");
}

export async function safelySendOrderConfirmationEmail(orderId: string) {
  try {
    await sendOrderConfirmationEmail(orderId);
  } catch (error) {
    console.error("order_confirmation_email_failed", error instanceof Error ? error.message : error);
  }
}

export async function safelySendOrderReadyForPickupEmail(orderId: string) {
  try {
    await sendOrderReadyForPickupEmail(orderId);
  } catch (error) {
    console.error("ready_for_pickup_email_failed", error instanceof Error ? error.message : error);
  }
}
