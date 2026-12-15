ALTER TABLE public.recipes
  ADD COLUMN IF NOT EXISTS protein_source text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS protein_grams integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS source_url text,
  ADD COLUMN IF NOT EXISTS source_name text NOT NULL DEFAULT 'Eget recept',
  ADD COLUMN IF NOT EXISTS is_vegetarian boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS difficulty text NOT NULL DEFAULT 'enkel';

ALTER TABLE public.recipes
  DROP CONSTRAINT IF EXISTS recipes_difficulty_check;

ALTER TABLE public.recipes
  ADD CONSTRAINT recipes_difficulty_check CHECK (difficulty IN ('enkel', 'avancerad'));

ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS is_weekend boolean NOT NULL DEFAULT false;