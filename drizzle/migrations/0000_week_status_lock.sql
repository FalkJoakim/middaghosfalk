ALTER TABLE public.weekly_menus
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS locked_at timestamptz,
  ADD COLUMN IF NOT EXISTS newsletter_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS rules_fingerprint text;

ALTER TABLE public.weekly_menus
  ADD CONSTRAINT weekly_menus_status_check CHECK (status IN ('draft','locked'));