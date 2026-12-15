-- Favoriter ska inte vara läsbara för anonyma besökare (exponerade created_by / användar-ID:n).
-- Appen läser favoriter via serverkod, så publik läsning behövs inte.
DROP POLICY "Favoriter är offentligt läsbara" ON public.recipe_favorites;
REVOKE SELECT ON public.recipe_favorites FROM anon;
CREATE POLICY "Favoriter läses av inloggade"
ON public.recipe_favorites
FOR SELECT
TO authenticated
USING (true);