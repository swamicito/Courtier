ALTER TABLE products
  ADD COLUMN IF NOT EXISTS sku text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS has_variants boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS low_stock_threshold integer NOT NULL DEFAULT 2 CHECK (low_stock_threshold >= 0),
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS archived_at timestamptz;

CREATE TABLE product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  name text NOT NULL,
  sku text NOT NULL DEFAULT '',
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  inventory_count integer NOT NULL DEFAULT 0 CHECK (inventory_count >= 0),
  low_stock_threshold integer NOT NULL DEFAULT 2 CHECK (low_stock_threshold >= 0),
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, name)
);
CREATE INDEX product_variants_club_idx ON product_variants(club_id, product_id, sort_order);
CREATE INDEX product_variants_public_idx ON product_variants(product_id, sort_order) WHERE active;

ALTER TABLE product_order_items
  ADD COLUMN IF NOT EXISTS product_variant_id uuid REFERENCES product_variants(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS variant_name_snapshot text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS product_order_items_variant_idx ON product_order_items(product_variant_id) WHERE product_variant_id IS NOT NULL;

ALTER TABLE inventory_events
  ADD COLUMN IF NOT EXISTS product_variant_id uuid REFERENCES product_variants(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS inventory_events_variant_idx ON inventory_events(product_variant_id, created_at DESC) WHERE product_variant_id IS NOT NULL;

ALTER TABLE product_orders
  ADD COLUMN IF NOT EXISTS expired_at timestamptz,
  ADD COLUMN IF NOT EXISTS pickup_token_ciphertext text;

ALTER TABLE product_orders DROP CONSTRAINT IF EXISTS product_orders_status_check;
ALTER TABLE product_orders
  ADD CONSTRAINT product_orders_status_check
  CHECK (status IN ('pending_payment','paid','ready_for_pickup','collected','canceled','expired'));

UPDATE product_orders
SET status='expired', expired_at=COALESCE(canceled_at, updated_at), canceled_at=NULL, cancel_reason=NULL, updated_at=now()
WHERE status='canceled' AND cancel_reason='Payment was not completed before the order expired';

CREATE INDEX IF NOT EXISTS product_orders_status_idx ON product_orders(club_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS product_orders_pickup_idx ON product_orders(club_id, status, ready_at, paid_at) WHERE status IN ('paid','ready_for_pickup');

ALTER TABLE analytics_events DROP CONSTRAINT IF EXISTS analytics_events_event_type_check;
ALTER TABLE analytics_events
  ADD CONSTRAINT analytics_events_event_type_check
  CHECK (event_type IN ('pageview','engagement','availability_check','hold_created','booking_confirmed','shop_order_placed'));

CREATE TABLE transactional_emails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  order_id uuid REFERENCES product_orders(id) ON DELETE CASCADE,
  recipient citext NOT NULL,
  template text NOT NULL CHECK (template IN ('order_confirmation','ready_for_pickup')),
  subject text NOT NULL,
  text_body text NOT NULL,
  html_body text NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','failed')),
  provider text NOT NULL DEFAULT 'log',
  provider_message_id text,
  error text NOT NULL DEFAULT '',
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, template)
);
CREATE INDEX transactional_emails_club_idx ON transactional_emails(club_id, created_at DESC);
CREATE INDEX transactional_emails_status_idx ON transactional_emails(status, created_at) WHERE status <> 'sent';
