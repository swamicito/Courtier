ALTER TABLE clubs ADD COLUMN IF NOT EXISTS waiver_text text;

CREATE TABLE IF NOT EXISTS liability_waivers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  hold_id uuid REFERENCES court_events(id) ON DELETE SET NULL,
  signer_name text NOT NULL,
  signer_email citext NOT NULL,
  waiver_text text NOT NULL,
  waiver_hash text NOT NULL,
  signature_image text NOT NULL,
  signature_type text NOT NULL DEFAULT 'drawn',
  agreed_checkbox boolean NOT NULL DEFAULT false,
  user_agent text NOT NULL DEFAULT '',
  ip_address text NOT NULL DEFAULT '',
  signed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS liability_waivers_club_idx ON liability_waivers(club_id, signed_at DESC);
CREATE INDEX IF NOT EXISTS liability_waivers_hold_idx ON liability_waivers(hold_id) WHERE hold_id IS NOT NULL;
