ALTER TABLE public.recipes
  ADD COLUMN IF NOT EXISTS calories_per_serving integer NOT NULL DEFAULT 0;

ALTER TABLE public.household_rules
  ADD COLUMN IF NOT EXISTS max_calories_per_serving integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS low_calorie_threshold integer NOT NULL DEFAULT 600,
  ADD COLUMN IF NOT EXISTS min_low_calorie_per_week integer NOT NULL DEFAULT 0;