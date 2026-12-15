ALTER TABLE public.household_rules RENAME COLUMN own_recipes_max TO max_ai_recipes;
ALTER TABLE public.household_rules RENAME COLUMN external_recipes_min TO max_external_recipes;
ALTER TABLE public.household_rules RENAME COLUMN favorite_days_per_week TO max_favorite_recipes;
ALTER TABLE public.household_rules DROP COLUMN IF EXISTS own_recipes_min;
ALTER TABLE public.household_rules ALTER COLUMN max_ai_recipes SET DEFAULT 4;
ALTER TABLE public.household_rules ALTER COLUMN max_external_recipes SET DEFAULT 4;
ALTER TABLE public.household_rules ALTER COLUMN max_favorite_recipes SET DEFAULT 2;