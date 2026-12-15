ALTER TABLE public.household_rules
  ADD COLUMN IF NOT EXISTS newsletter_weekday integer NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS newsletter_hour integer NOT NULL DEFAULT 8;