ALTER TABLE transactional_emails DROP CONSTRAINT IF EXISTS transactional_emails_template_check;
ALTER TABLE transactional_emails DROP CONSTRAINT IF EXISTS transactional_emails_order_id_template_key;

ALTER TABLE transactional_emails
  ADD COLUMN IF NOT EXISTS court_event_id uuid REFERENCES court_events(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS payment_id uuid REFERENCES payments(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS contact_message_id uuid REFERENCES contact_messages(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS tour_lead_id uuid REFERENCES tour_leads(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS audience text NOT NULL DEFAULT 'customer',
  ADD COLUMN IF NOT EXISTS reply_to citext,
  ADD COLUMN IF NOT EXISTS dedupe_key text;

UPDATE transactional_emails
SET dedupe_key = COALESCE('order:' || order_id::text || ':' || template, 'legacy:' || id::text)
WHERE dedupe_key IS NULL;

ALTER TABLE transactional_emails ALTER COLUMN dedupe_key SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS transactional_emails_dedupe_key_uidx ON transactional_emails(dedupe_key);
CREATE INDEX IF NOT EXISTS transactional_emails_court_event_idx ON transactional_emails(court_event_id, created_at DESC) WHERE court_event_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS transactional_emails_payment_idx ON transactional_emails(payment_id, created_at DESC) WHERE payment_id IS NOT NULL;

ALTER TABLE court_events
  ADD COLUMN IF NOT EXISTS cancellation_token_ciphertext text;
