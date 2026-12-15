CREATE TABLE IF NOT EXISTS tour_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  name text NOT NULL,
  email citext NOT NULL,
  phone text NOT NULL DEFAULT '',
  preferred_windows text[] NOT NULL DEFAULT '{}',
  household_interest text[] NOT NULL DEFAULT '{}',
  preferred_reply text NOT NULL DEFAULT 'email',
  notes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','tour_scheduled','completed','closed')),
  owner_staff_id uuid REFERENCES staff_members(id) ON DELETE SET NULL,
  disposition text NOT NULL DEFAULT '',
  next_action text NOT NULL DEFAULT '',
  source text NOT NULL DEFAULT 'website',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tour_leads_club_idx ON tour_leads(club_id, created_at DESC);

