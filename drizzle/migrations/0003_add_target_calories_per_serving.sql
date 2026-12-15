ALTER TABLE public.household_rules
  ADD COLUMN IF NOT EXISTS target_calories_per_serving integer NOT NULL DEFAULT 0;