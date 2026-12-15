-- Hela databasschemat i en fil, för att klistra in i Supabase SQL Editor.
-- Genererad från supabase/migrations/ – kör den EN gång på ett tomt projekt.

-- ==== 20260824173310_3e6b74d5-b5ef-4fd2-9fc2-7b7cfc65bfbd.sql ====
CREATE TABLE public.recipes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  servings INTEGER NOT NULL DEFAULT 4,
  time_minutes INTEGER NOT NULL DEFAULT 30,
  tags TEXT[] NOT NULL DEFAULT '{}',
  ingredients JSONB NOT NULL DEFAULT '[]'::jsonb,
  steps TEXT[] NOT NULL DEFAULT '{}',
  source TEXT NOT NULL DEFAULT 'egen',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.weekly_menus (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  week_start DATE NOT NULL UNIQUE,
  week_number INTEGER NOT NULL,
  year INTEGER NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.menu_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  menu_id UUID NOT NULL REFERENCES public.weekly_menus(id) ON DELETE CASCADE,
  day_index INTEGER NOT NULL CHECK (day_index BETWEEN 0 AND 6),
  recipe_id UUID NOT NULL REFERENCES public.recipes(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (menu_id, day_index)
);

CREATE TABLE public.email_recipients (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  active BOOLEAN NOT NULL DEFAULT true,
  last_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.recipes TO anon, authenticated;
GRANT SELECT ON public.weekly_menus TO anon, authenticated;
GRANT SELECT ON public.menu_items TO anon, authenticated;
GRANT ALL ON public.recipes TO service_role;
GRANT ALL ON public.weekly_menus TO service_role;
GRANT ALL ON public.menu_items TO service_role;
GRANT ALL ON public.email_recipients TO service_role;

ALTER TABLE public.recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_menus ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_recipients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Recept är offentligt läsbara" ON public.recipes FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Veckomenyer är offentligt läsbara" ON public.weekly_menus FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Menyns dagar är offentligt läsbara" ON public.menu_items FOR SELECT TO anon, authenticated USING (true);

CREATE OR REPLACE FUNCTION public.update_updated_at_column() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_recipes_updated_at BEFORE UPDATE ON public.recipes
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.recipes (title, description, servings, time_minutes, tags, ingredients, steps, source) VALUES
('Krämig laxpasta med dill', 'Snabb vardagspasta med varmrökt lax, citron och massor av dill.', 4, 25, ARRAY['fisk','snabbt'], '[{"item":"tagliatelle","qty":"400 g"},{"item":"varmrökt lax","qty":"300 g"},{"item":"matlagningsgrädde","qty":"3 dl"},{"item":"dill","qty":"1 kruka"},{"item":"citron","qty":"1 st"},{"item":"gul lök","qty":"1 st"}]'::jsonb, ARRAY['Koka pastan al dente.','Fräs finhackad lök mjuk i olja.','Häll på grädden, låt sjuda 5 min.','Vänd ner lax i bitar, dill och citronsaft.','Blanda med pastan och smaka av med salt och peppar.'], 'egen'),
('Ugnsbakad kycklinggryta med rotfrukter', 'Allt i en form – kyckling, morötter och palsternacka med timjan.', 4, 55, ARRAY['kyckling','ugn'], '[{"item":"kycklinglårfilé","qty":"800 g"},{"item":"morötter","qty":"4 st"},{"item":"palsternacka","qty":"2 st"},{"item":"rödlök","qty":"2 st"},{"item":"vitlök","qty":"4 klyftor"},{"item":"timjan","qty":"1 knippe"},{"item":"olivolja","qty":"1 dl"}]'::jsonb, ARRAY['Sätt ugnen på 200 grader.','Skala och grovhacka rotfrukterna, lägg i en form.','Lägg kycklingen ovanpå, ringla olivolja och strö över timjan.','Baka 45 minuter, vänd en gång.'], 'egen'),
('Linsgryta med kokos och spenat', 'Mättande vegetarisk gryta med röda linser och lime.', 4, 30, ARRAY['vegetariskt','gryta'], '[{"item":"röda linser","qty":"3 dl"},{"item":"kokosmjölk","qty":"400 ml"},{"item":"krossade tomater","qty":"400 g"},{"item":"babyspenat","qty":"150 g"},{"item":"curry","qty":"2 msk"},{"item":"lime","qty":"1 st"},{"item":"gul lök","qty":"1 st"}]'::jsonb, ARRAY['Fräs lök och curry i olja.','Tillsätt linser, tomater och kokosmjölk.','Sjud 20 minuter under lock.','Vänd ner spenaten och pressa över lime.'], 'egen'),
('Köttbullar med potatismos och lingon', 'Husmanskost som alltid funkar en tisdag.', 4, 45, ARRAY['husman','barnvänligt'], '[{"item":"blandfärs","qty":"600 g"},{"item":"ströbröd","qty":"1 dl"},{"item":"mjölk","qty":"1 dl"},{"item":"potatis","qty":"1 kg"},{"item":"smör","qty":"50 g"},{"item":"lingonsylt","qty":"1 burk"}]'::jsonb, ARRAY['Blanda färs, ströbröd, mjölk, salt och peppar. Låt svälla 10 min.','Rulla bullar och stek gyllene i smör.','Koka potatisen mjuk, mosa med smör och mjölk.','Servera med lingonsylt.'], 'egen'),
('Halloumitacos med mangosalsa', 'Fredagsmys med stekt halloumi och frisk salsa.', 4, 30, ARRAY['vegetariskt','fredag'], '[{"item":"halloumi","qty":"500 g"},{"item":"tortillabröd","qty":"8 st"},{"item":"mango","qty":"1 st"},{"item":"rödlök","qty":"1 st"},{"item":"koriander","qty":"1 kruka"},{"item":"lime","qty":"2 st"},{"item":"gräddfil","qty":"2 dl"}]'::jsonb, ARRAY['Skär halloumin i skivor och stek gyllene.','Tärna mango och rödlök, blanda med koriander och limesaft.','Värm bröden.','Bygg tacos med halloumi, salsa och gräddfil.'], 'egen'),
('Ugnsbakad torsk med brynt smör', 'Enkel fisk med potatis och ärtor.', 4, 35, ARRAY['fisk','ugn'], '[{"item":"torskrygg","qty":"700 g"},{"item":"färskpotatis","qty":"800 g"},{"item":"smör","qty":"100 g"},{"item":"gröna ärtor","qty":"300 g"},{"item":"persilja","qty":"1 kruka"},{"item":"citron","qty":"1 st"}]'::jsonb, ARRAY['Sätt ugnen på 175 grader och baka torsken 15–18 min.','Koka potatisen.','Bryn smöret gyllene och blanda med hackad persilja.','Servera fisken med potatis, ärtor och smöret.'], 'egen'),
('Pasta med tomat, vitlök och basilika', 'Skafferirätt på tio minuter.', 4, 20, ARRAY['vegetariskt','snabbt','budget'], '[{"item":"spaghetti","qty":"400 g"},{"item":"krossade tomater","qty":"800 g"},{"item":"vitlök","qty":"4 klyftor"},{"item":"basilika","qty":"1 kruka"},{"item":"olivolja","qty":"0,5 dl"},{"item":"parmesan","qty":"100 g"}]'::jsonb, ARRAY['Koka pastan.','Fräs skivad vitlök i olivolja utan att bränna.','Tillsätt tomaterna och sjud 10 min.','Blanda med pastan, toppa med basilika och parmesan.'], 'egen'),
('Korvstroganoff med ris', 'Barnens favorit, klar på en kvart.', 4, 25, ARRAY['snabbt','barnvänligt','budget'], '[{"item":"falukorv","qty":"400 g"},{"item":"tomatpuré","qty":"2 msk"},{"item":"matlagningsgrädde","qty":"3 dl"},{"item":"gul lök","qty":"1 st"},{"item":"ris","qty":"4 dl"},{"item":"dijonsenap","qty":"1 msk"}]'::jsonb, ARRAY['Koka riset.','Strimla korven och stek den.','Tillsätt lök och tomatpuré, fräs en minut.','Häll på grädden och senapen, sjud 10 min.'], 'egen'),
('Kikärtsbiffar med tzatziki', 'Krispiga biffar med gurka och yoghurt.', 4, 40, ARRAY['vegetariskt'], '[{"item":"kikärtor","qty":"2 burkar"},{"item":"ströbröd","qty":"1 dl"},{"item":"ägg","qty":"1 st"},{"item":"turkisk yoghurt","qty":"3 dl"},{"item":"gurka","qty":"1 st"},{"item":"vitlök","qty":"2 klyftor"},{"item":"spiskummin","qty":"1 tsk"}]'::jsonb, ARRAY['Mixa kikärtor med ägg, ströbröd och spiskummin.','Forma biffar och stek gyllene.','Riv gurkan, blanda med yoghurt och pressad vitlök.','Servera med bröd eller sallad.'], 'egen'),
('Krämig svamprisotto', 'Långsam söndagsmat med kantareller och parmesan.', 4, 50, ARRAY['vegetariskt','helg'], '[{"item":"riso­ttoris","qty":"4 dl"},{"item":"kantareller","qty":"400 g"},{"item":"grönsaksfond","qty":"1,5 l"},{"item":"vitt vin","qty":"2 dl"},{"item":"parmesan","qty":"100 g"},{"item":"smör","qty":"50 g"},{"item":"schalottenlök","qty":"2 st"}]'::jsonb, ARRAY['Fräs lök mjuk i smör, tillsätt riset.','Häll på vinet och låt koka in.','Tillsätt fonden lite i taget under omrörning, 20 min.','Stek svampen separat och vänd ner den med parmesan och smör.'], 'egen');

WITH m AS (
  INSERT INTO public.weekly_menus (week_start, week_number, year, note)
  VALUES (date_trunc('week', now())::date, EXTRACT(week FROM now())::int, EXTRACT(isoyear FROM now())::int, 'Blandad vecka med fisk, vego och lite husman.')
  RETURNING id
), r AS (
  SELECT id, row_number() OVER (ORDER BY created_at) - 1 AS rn FROM public.recipes
)
INSERT INTO public.menu_items (menu_id, day_index, recipe_id)
SELECT m.id, r.rn, r.id FROM m CROSS JOIN r WHERE r.rn <= 6;
-- ==== 20260825121037_0e0879f4-6361-493e-a9ae-207d29608c50.sql ====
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
-- ==== 20260825124440_bbb0f282-8f66-448f-9e20-cfd0710cd085.sql ====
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
-- ==== 20260827052804_bbd1e30a-c00a-418a-81ef-867538fe0d4b.sql ====
ALTER TABLE public.household_rules ADD COLUMN IF NOT EXISTS external_recipes_min integer NOT NULL DEFAULT 3;
-- ==== 20260827073041_59e0409e-fd3b-4d05-a172-e2048fb8592b.sql ====
CREATE TABLE public.recipe_favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipe_id uuid NOT NULL REFERENCES public.recipes(id) ON DELETE CASCADE,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (recipe_id)
);

GRANT SELECT ON public.recipe_favorites TO anon;
GRANT SELECT, INSERT, DELETE ON public.recipe_favorites TO authenticated;
GRANT ALL ON public.recipe_favorites TO service_role;

ALTER TABLE public.recipe_favorites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Favoriter är offentligt läsbara"
  ON public.recipe_favorites FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Inloggade kan lägga till favoriter"
  ON public.recipe_favorites FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Inloggade kan ta bort favoriter"
  ON public.recipe_favorites FOR DELETE
  TO authenticated
  USING (true);
-- ==== 20260827074154_eb14d44a-3580-4190-b5fe-769cf68ed0e9.sql ====
CREATE TABLE public.allowed_emails (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  email text NOT NULL UNIQUE,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
GRANT ALL ON public.allowed_emails TO service_role;
ALTER TABLE public.allowed_emails ENABLE ROW LEVEL SECURITY;
-- ==== 20260827100541_0e06e619-c283-4f15-aba4-cbd061ac2267.sql ====
ALTER TABLE public.household_rules ADD COLUMN IF NOT EXISTS favorite_days_per_week integer NOT NULL DEFAULT 1;
-- ==== 20260829063901_8e6efc0d-2717-423b-b9bc-b4eddf892048.sql ====
ALTER TABLE public.recipes ADD COLUMN IF NOT EXISTS is_ai boolean NOT NULL DEFAULT false;
-- ==== 20260829094333_e99a078b-d9b0-48c9-a377-3c5cdb65d512.sql ====
ALTER TABLE public.household_rules ADD COLUMN IF NOT EXISTS max_fish_per_week integer NOT NULL DEFAULT 2;
-- ==== 20260830063612_75ab5ce8-af2c-4251-80d2-0d14592e67b8.sql ====
ALTER TABLE public.household_rules ADD COLUMN IF NOT EXISTS field_order text[] NOT NULL DEFAULT '{}'::text[];
-- ==== 20260830064148_25550f0b-b53c-4b8b-8e86-2965c7d1872a.sql ====
ALTER TABLE public.household_rules RENAME COLUMN own_recipes_max TO max_ai_recipes;
ALTER TABLE public.household_rules RENAME COLUMN external_recipes_min TO max_external_recipes;
ALTER TABLE public.household_rules RENAME COLUMN favorite_days_per_week TO max_favorite_recipes;
ALTER TABLE public.household_rules DROP COLUMN IF EXISTS own_recipes_min;
ALTER TABLE public.household_rules ALTER COLUMN max_ai_recipes SET DEFAULT 4;
ALTER TABLE public.household_rules ALTER COLUMN max_external_recipes SET DEFAULT 4;
ALTER TABLE public.household_rules ALTER COLUMN max_favorite_recipes SET DEFAULT 2;
-- ==== 20260830070003_1529862b-6b5a-46f9-ab7d-9440da4a90a1.sql ====
UPDATE public.household_rules
SET forbidden_ingredients = (
  SELECT array_agg(DISTINCT item)
  FROM unnest(coalesce(forbidden_ingredients, '{}') || coalesce(red_meat, '{}')) AS item
)
WHERE red_meat IS NOT NULL;

ALTER TABLE public.household_rules DROP COLUMN red_meat;
-- ==== 20260905080015_cf8ce820-c235-4539-a47e-39c2107941ef.sql ====
ALTER TABLE public.household_rules ADD COLUMN IF NOT EXISTS max_same_protein_per_week integer NOT NULL DEFAULT 2;
-- Lås hushållet till din adress innan någon annan hinner logga in:
-- insert into public.allowed_emails (email) values ('din@adress.se');
