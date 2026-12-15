CREATE TABLE public.household_rules (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  min_protein_grams integer NOT NULL DEFAULT 30,
  dinners_per_week integer NOT NULL DEFAULT 7,
  min_vegetarian_per_week integer NOT NULL DEFAULT 3,
  own_recipes_min integer NOT NULL DEFAULT 3,
  own_recipes_max integer NOT NULL DEFAULT 4,
  default_servings integer NOT NULL DEFAULT 4,
  weekday_min_minutes integer NOT NULL DEFAULT 30,
  weekday_max_minutes integer NOT NULL DEFAULT 45,
  weekend_start_day integer NOT NULL DEFAULT 4,
  forbidden_ingredients text[] NOT NULL DEFAULT ARRAY['kalkon','champinjon','tofu'],
  red_meat text[] NOT NULL DEFAULT ARRAY['nötkött','nötfärs','oxfilé','ryggbiff','entrecôte','högrev','fläskkött','fläskfilé','kotlett','karré','lamm','vilt','älg','rådjur','blandfärs','bacon'],
  allowed_sources jsonb NOT NULL DEFAULT '[{"name":"ICA","domains":["ica.se"]},{"name":"Arla","domains":["arla.se"]},{"name":"Coop","domains":["coop.se"]},{"name":"Portionen under tian","domains":["portionenundertian.se"]},{"name":"Köket","domains":["koket.se"]},{"name":"Zeinas Kitchen","domains":["zeinaskitchen.se"]}]'::jsonb,
  extra_notes text NOT NULL DEFAULT '',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT ALL ON public.household_rules TO service_role;

ALTER TABLE public.household_rules ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER update_household_rules_updated_at
BEFORE UPDATE ON public.household_rules
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.household_rules (id) VALUES (gen_random_uuid());