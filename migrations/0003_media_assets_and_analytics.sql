ALTER TABLE assets
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'file',
  ADD COLUMN IF NOT EXISTS width integer CHECK (width IS NULL OR width > 0),
  ADD COLUMN IF NOT EXISTS height integer CHECK (height IS NULL OR height > 0),
  ADD COLUMN IF NOT EXISTS duration_seconds numeric(10,2) CHECK (duration_seconds IS NULL OR duration_seconds > 0),
  ADD COLUMN IF NOT EXISTS poster_asset_id uuid REFERENCES assets(id) ON DELETE SET NULL;

ALTER TABLE assets ALTER COLUMN byte_size TYPE bigint;

UPDATE assets SET kind = CASE
  WHEN content_type LIKE 'image/%' THEN 'image'
  WHEN content_type LIKE 'video/%' THEN 'video'
  WHEN content_type = 'application/pdf' THEN 'document'
  ELSE 'file'
END;

ALTER TABLE assets
  DROP CONSTRAINT IF EXISTS assets_kind_check,
  ADD CONSTRAINT assets_kind_check CHECK (kind IN ('image','video','document','file'));

CREATE INDEX IF NOT EXISTS assets_poster_idx ON assets(poster_asset_id) WHERE poster_asset_id IS NOT NULL;

CREATE TABLE analytics_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('pageview','engagement','availability_check','hold_created','booking_confirmed')),
  path text NOT NULL DEFAULT '/',
  referrer text NOT NULL DEFAULT '',
  utm_source text NOT NULL DEFAULT '',
  utm_medium text NOT NULL DEFAULT '',
  utm_campaign text NOT NULL DEFAULT '',
  utm_term text NOT NULL DEFAULT '',
  utm_content text NOT NULL DEFAULT '',
  country text NOT NULL DEFAULT '',
  device_type text NOT NULL DEFAULT 'unknown' CHECK (device_type IN ('desktop','mobile','tablet','unknown')),
  visitor_hash text,
  session_id text NOT NULL DEFAULT '',
  duration_ms integer CHECK (duration_ms IS NULL OR (duration_ms >= 0 AND duration_ms <= 7200000)),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX analytics_events_club_created_idx ON analytics_events(club_id, created_at DESC);
CREATE INDEX analytics_events_club_type_created_idx ON analytics_events(club_id, event_type, created_at DESC);
CREATE INDEX analytics_events_session_idx ON analytics_events(club_id, session_id, created_at) WHERE session_id <> '';
