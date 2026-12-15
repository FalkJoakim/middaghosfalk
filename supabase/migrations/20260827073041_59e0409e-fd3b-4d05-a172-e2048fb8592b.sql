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