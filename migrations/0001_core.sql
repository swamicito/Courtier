CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email citext NOT NULL UNIQUE,
  full_name text NOT NULL,
  auth_provider text NOT NULL DEFAULT 'dev',
  auth_subject text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX user_sessions_user_idx ON user_sessions(user_id);

CREATE TABLE clubs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug citext NOT NULL UNIQUE,
  name text NOT NULL,
  timezone text NOT NULL DEFAULT 'America/New_York',
  contact_email citext,
  phone text,
  address_line1 text,
  address_line2 text,
  city text,
  region text,
  postal_code text,
  country text DEFAULT 'US',
  description text,
  hero_headline text,
  hero_subheadline text,
  onboarding_step integer NOT NULL DEFAULT 1,
  onboarding_completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (slug ~ '^[a-z0-9][a-z0-9-]*[a-z0-9]$')
);

CREATE TABLE club_memberships (
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner','front_desk','content_editor')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (club_id, user_id)
);
CREATE INDEX club_memberships_user_idx ON club_memberships(user_id);

CREATE TABLE club_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  domain citext NOT NULL UNIQUE,
  verification_token text NOT NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX club_domains_club_idx ON club_domains(club_id);

CREATE TABLE site_contents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('draft','published')),
  version integer NOT NULL,
  content jsonb NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  UNIQUE (club_id, status, version)
);
CREATE UNIQUE INDEX site_contents_one_draft_idx ON site_contents(club_id) WHERE status = 'draft';
CREATE INDEX site_contents_published_idx ON site_contents(club_id, published_at DESC) WHERE status = 'published';

CREATE TABLE assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  filename text NOT NULL,
  content_type text NOT NULL,
  byte_size integer NOT NULL CHECK (byte_size >= 0),
  storage_key text NOT NULL UNIQUE,
  purpose text NOT NULL DEFAULT 'site',
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','public')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX assets_club_idx ON assets(club_id);

CREATE TABLE courts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  name text NOT NULL,
  surface text NOT NULL DEFAULT 'hard',
  indoor boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (club_id, name)
);
CREATE INDEX courts_club_idx ON courts(club_id, sort_order);

CREATE TABLE rate_bands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  name text NOT NULL,
  days_of_week smallint[] NOT NULL,
  start_minutes smallint NOT NULL CHECK (start_minutes >= 0 AND start_minutes < 1440),
  end_minutes smallint NOT NULL CHECK (end_minutes > 0 AND end_minutes <= 1440),
  hourly_rate_cents integer NOT NULL CHECK (hourly_rate_cents >= 0),
  priority integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (start_minutes < end_minutes),
  CHECK (array_length(days_of_week, 1) > 0)
);
CREATE INDEX rate_bands_club_idx ON rate_bands(club_id) WHERE active;

CREATE TABLE booking_policies (
  club_id uuid PRIMARY KEY REFERENCES clubs(id) ON DELETE CASCADE,
  min_duration_minutes integer NOT NULL DEFAULT 60,
  max_duration_minutes integer NOT NULL DEFAULT 120,
  increment_minutes integer NOT NULL DEFAULT 30,
  min_booking_notice_minutes integer NOT NULL DEFAULT 60,
  max_booking_days integer NOT NULL DEFAULT 14,
  cancellation_cutoff_minutes integer NOT NULL DEFAULT 24 * 60,
  hold_minutes integer NOT NULL DEFAULT 10,
  currency text NOT NULL DEFAULT 'USD',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (min_duration_minutes > 0),
  CHECK (max_duration_minutes >= min_duration_minutes),
  CHECK (increment_minutes > 0),
  CHECK (hold_minutes BETWEEN 2 AND 60)
);

CREATE TABLE operating_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  open_minutes smallint NOT NULL CHECK (open_minutes >= 0 AND open_minutes < 1440),
  close_minutes smallint NOT NULL CHECK (close_minutes > 0 AND close_minutes <= 1440),
  closed boolean NOT NULL DEFAULT false,
  CHECK (closed OR open_minutes < close_minutes),
  UNIQUE (club_id, weekday)
);

CREATE TABLE hours_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  override_date date NOT NULL,
  open_minutes smallint CHECK (open_minutes >= 0 AND open_minutes < 1440),
  close_minutes smallint CHECK (close_minutes > 0 AND close_minutes <= 1440),
  closed boolean NOT NULL DEFAULT false,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (club_id, override_date),
  CHECK (closed OR (open_minutes IS NOT NULL AND close_minutes IS NOT NULL AND open_minutes < close_minutes))
);

CREATE TABLE staff_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  name text NOT NULL,
  role_title text NOT NULL DEFAULT '',
  email citext,
  phone text,
  bio text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  visible boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX staff_members_club_idx ON staff_members(club_id, sort_order);

CREATE TABLE program_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  audience text NOT NULL CHECK (audience IN ('adult','junior')),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  coach_name text NOT NULL DEFAULT '',
  age_range text NOT NULL DEFAULT '',
  level text NOT NULL DEFAULT '',
  schedule_text text NOT NULL DEFAULT '',
  start_date date,
  end_date date,
  tuition_cents integer CHECK (tuition_cents IS NULL OR tuition_cents >= 0),
  currency text NOT NULL DEFAULT 'USD',
  registration_status text NOT NULL DEFAULT 'inquiry' CHECK (registration_status IN ('open','waitlist','closed','inquiry')),
  registration_url text,
  featured boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  source_program_id uuid REFERENCES program_sessions(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (start_date IS NULL OR end_date IS NULL OR start_date <= end_date)
);
CREATE INDEX program_sessions_public_idx ON program_sessions(club_id, audience, start_date) WHERE status = 'published';

CREATE TABLE posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  image_asset_id uuid REFERENCES assets(id) ON DELETE SET NULL,
  link_url text,
  link_label text,
  featured_home boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX posts_public_idx ON posts(club_id, published_at DESC) WHERE status = 'published';

CREATE TABLE announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  severity text NOT NULL DEFAULT 'info' CHECK (severity IN ('info','warning','urgent')),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (starts_at < ends_at)
);
CREATE INDEX announcements_public_idx ON announcements(club_id, starts_at DESC) WHERE status = 'published';

CREATE TABLE recurring_block_series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  court_id uuid NOT NULL REFERENCES courts(id) ON DELETE CASCADE,
  title text NOT NULL,
  block_type text NOT NULL DEFAULT 'lesson' CHECK (block_type IN ('lesson','contract','maintenance','closure','other')),
  weekday smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  start_minutes smallint NOT NULL CHECK (start_minutes >= 0 AND start_minutes < 1440),
  end_minutes smallint NOT NULL CHECK (end_minutes > 0 AND end_minutes <= 1440),
  series_start_date date NOT NULL,
  occurrences integer NOT NULL CHECK (occurrences BETWEEN 1 AND 104),
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (start_minutes < end_minutes)
);
CREATE INDEX recurring_block_series_club_idx ON recurring_block_series(club_id);

CREATE TABLE court_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  court_id uuid NOT NULL REFERENCES courts(id) ON DELETE RESTRICT,
  event_type text NOT NULL CHECK (event_type IN ('hold','reservation','block')),
  event_status text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  time_range tstzrange GENERATED ALWAYS AS (tstzrange(starts_at, ends_at, '[)')) STORED,
  customer_name text,
  customer_email citext,
  customer_phone text,
  source text CHECK (source IN ('staff','public')),
  quoted_total_cents integer CHECK (quoted_total_cents IS NULL OR quoted_total_cents >= 0),
  price_breakdown jsonb,
  currency text NOT NULL DEFAULT 'USD',
  hold_expires_at timestamptz,
  cancellation_token_hash text,
  cancellation_requested_at timestamptz,
  canceled_at timestamptz,
  canceled_by uuid REFERENCES users(id) ON DELETE SET NULL,
  cancellation_reason text,
  block_title text,
  block_type text CHECK (block_type IS NULL OR block_type IN ('lesson','contract','maintenance','closure','other')),
  series_id uuid REFERENCES recurring_block_series(id) ON DELETE SET NULL,
  series_occurrence_date date,
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (starts_at < ends_at),
  CHECK (
    (event_type = 'hold' AND event_status IN ('active','converted','expired','cancelled')) OR
    (event_type = 'reservation' AND event_status IN ('confirmed','cancellation_requested','cancelled')) OR
    (event_type = 'block' AND event_status IN ('active','cancelled'))
  ),
  CHECK (event_type <> 'hold' OR hold_expires_at IS NOT NULL),
  CHECK (event_type <> 'reservation' OR customer_name IS NOT NULL),
  CHECK (event_type <> 'block' OR block_title IS NOT NULL)
);

ALTER TABLE court_events
  ADD CONSTRAINT court_events_no_overlap
  EXCLUDE USING gist (
    court_id WITH =,
    time_range WITH &&
  )
  WHERE (
    (event_type = 'hold' AND event_status = 'active') OR
    (event_type = 'reservation' AND event_status IN ('confirmed','cancellation_requested')) OR
    (event_type = 'block' AND event_status = 'active')
  );

CREATE UNIQUE INDEX court_events_cancellation_token_idx ON court_events(cancellation_token_hash) WHERE cancellation_token_hash IS NOT NULL;
CREATE INDEX court_events_club_time_idx ON court_events(club_id, starts_at);
CREATE INDEX court_events_court_time_idx ON court_events(court_id, starts_at);
CREATE INDEX court_events_series_idx ON court_events(series_id, series_occurrence_date);
CREATE INDEX court_events_active_holds_idx ON court_events(hold_expires_at) WHERE event_type = 'hold' AND event_status = 'active';

CREATE TABLE payment_settings (
  club_id uuid PRIMARY KEY REFERENCES clubs(id) ON DELETE CASCADE,
  pay_at_club_enabled boolean NOT NULL DEFAULT true,
  stripe_enabled boolean NOT NULL DEFAULT false,
  stripe_account_id text,
  stripe_webhook_secret text,
  statement_descriptor text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE product_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  customer_name text NOT NULL,
  customer_email citext NOT NULL,
  customer_phone text,
  status text NOT NULL DEFAULT 'pending_payment' CHECK (status IN ('pending_payment','paid','ready_for_pickup','collected','canceled')),
  payment_method text NOT NULL DEFAULT 'pay_at_pickup' CHECK (payment_method IN ('pay_at_pickup','stripe')),
  total_cents integer NOT NULL CHECK (total_cents >= 0),
  currency text NOT NULL DEFAULT 'USD',
  expires_at timestamptz,
  pickup_instructions text NOT NULL DEFAULT '',
  pickup_token_hash text,
  paid_at timestamptz,
  ready_at timestamptz,
  collected_at timestamptz,
  canceled_at timestamptz,
  cancel_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX product_orders_club_idx ON product_orders(club_id, created_at DESC);
CREATE INDEX product_orders_expiry_idx ON product_orders(expires_at) WHERE status = 'pending_payment';

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  court_event_id uuid REFERENCES court_events(id) ON DELETE SET NULL,
  product_order_id uuid REFERENCES product_orders(id) ON DELETE SET NULL,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  refunded_amount_cents integer NOT NULL DEFAULT 0 CHECK (refunded_amount_cents >= 0),
  currency text NOT NULL DEFAULT 'USD',
  method text NOT NULL CHECK (method IN ('cash','check','external_terminal','stripe')),
  status text NOT NULL CHECK (status IN ('pending','succeeded','failed','canceled','refunded','partially_refunded','late_needs_review')),
  provider text NOT NULL DEFAULT 'manual',
  provider_payment_id text,
  provider_event_id text,
  idempotency_key text NOT NULL,
  notes text NOT NULL DEFAULT '',
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (court_event_id IS NOT NULL OR product_order_id IS NOT NULL),
  UNIQUE (provider, provider_payment_id),
  UNIQUE (club_id, idempotency_key)
);
CREATE INDEX payments_club_idx ON payments(club_id, created_at DESC);
CREATE INDEX payments_event_idx ON payments(court_event_id);
CREATE INDEX payments_order_idx ON payments(product_order_id);

CREATE TABLE payment_webhook_events (
  provider text NOT NULL,
  provider_event_id text NOT NULL,
  club_id uuid REFERENCES clubs(id) ON DELETE SET NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  processing_result text NOT NULL,
  payload jsonb NOT NULL,
  PRIMARY KEY (provider, provider_event_id)
);

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  photo_asset_id uuid REFERENCES assets(id) ON DELETE SET NULL,
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  currency text NOT NULL DEFAULT 'USD',
  inventory_count integer NOT NULL DEFAULT 0 CHECK (inventory_count >= 0),
  pickup_instructions text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_public_idx ON products(club_id, name) WHERE active;

CREATE TABLE product_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES product_orders(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price_cents integer NOT NULL CHECK (unit_price_cents >= 0),
  product_name_snapshot text NOT NULL
);
CREATE INDEX product_order_items_order_idx ON product_order_items(order_id);

CREATE TABLE inventory_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  order_id uuid REFERENCES product_orders(id) ON DELETE SET NULL,
  delta integer NOT NULL,
  reason text NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inventory_events_product_idx ON inventory_events(product_id, created_at DESC);

CREATE TABLE platform_subscriptions (
  club_id uuid PRIMARY KEY REFERENCES clubs(id) ON DELETE CASCADE,
  plan text NOT NULL DEFAULT 'launch',
  status text NOT NULL DEFAULT 'trialing' CHECK (status IN ('trialing','active','past_due','canceled')),
  stripe_customer_id text,
  stripe_subscription_id text,
  current_period_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid REFERENCES clubs(id) ON DELETE SET NULL,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_club_idx ON audit_log(club_id, created_at DESC);
