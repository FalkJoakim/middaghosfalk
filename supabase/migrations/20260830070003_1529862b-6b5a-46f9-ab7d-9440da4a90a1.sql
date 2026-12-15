UPDATE public.household_rules
SET forbidden_ingredients = (
  SELECT array_agg(DISTINCT item)
  FROM unnest(coalesce(forbidden_ingredients, '{}') || coalesce(red_meat, '{}')) AS item
)
WHERE red_meat IS NOT NULL;

ALTER TABLE public.household_rules DROP COLUMN red_meat;