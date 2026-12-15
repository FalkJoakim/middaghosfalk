ALTER TABLE public.household_rules
  ADD COLUMN IF NOT EXISTS lock_weeks boolean NOT NULL DEFAULT true;

-- Hushållet vill tills vidare kunna ändra alla veckor.
UPDATE public.household_rules SET lock_weeks = false;