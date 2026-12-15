import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";

import { recipeQuery } from "@/lib/queries";
import { recipeCategory } from "@/lib/menu-types";
import { FavoriteButton } from "@/components/FavoriteButton";
import { RecipeNote } from "@/components/RecipeNote";


export const Route = createFileRoute("/recept/$id")({
  loader: async ({ context, params }) => {
    const recipe = await context.queryClient.ensureQueryData(recipeQuery(params.id));
    if (!recipe) throw notFound();
    return recipe;
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return {
        meta: [{ title: "Receptet hittades inte" }, { name: "robots", content: "noindex" }],
      };
    }
    const title = `${loaderData.title} – Middag hos Falk`;
    const description = loaderData.description || `Recept på ${loaderData.title} för fyra personer.`;
    return {
      meta: [
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
      ],
    };
  },
  component: RecipePage,
});

/** Skalar talen i en mängdangivelse, t.ex. "1 ½ dl" eller "2-3 st". */
function scaleQty(qty: string, factor: number): string {
  if (factor === 1 || !qty) return qty;
  const fracs: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75 };
  return qty.replace(/(\d+(?:[.,]\d+)?)?\s?([½¼¾])?/g, (m, num, frac) => {
    if (!num && !frac) return m;
    const value = (num ? Number(num.replace(",", ".")) : 0) + (frac ? (fracs[frac] ?? 0) : 0);
    const scaled = Math.round(value * factor * 10) / 10;
    return String(scaled).replace(".", ",") + (m.endsWith(" ") ? " " : "");
  });
}

function RecipePage() {
  const { id } = Route.useParams();
  const { data: recipe } = useSuspenseQuery(recipeQuery(id));
  const [servings, setServings] = useState(recipe?.servings || 4);
  if (!recipe) return null;

  const factor = servings / (recipe.servings || 4);
  const cat = recipeCategory(recipe);

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-8 lg:py-12">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Veckan
      </Link>

      <div className="mt-6 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold uppercase tracking-widest text-primary">
            {cat.label}
          </p>
          <h1 className="mt-2 text-4xl leading-tight">{recipe.title}</h1>
          <p className="mt-2 text-lg italic text-muted-foreground">{recipe.description}</p>
        </div>
        <FavoriteButton recipeId={recipe.id} className="mt-2 shrink-0" />
      </div>

      {/* Stats-rad – enkel, utan box */}
      <div className="mt-6 grid grid-cols-4 gap-4 border-b border-border pb-5">
        <div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Tid</div>
          <div className="mt-1 font-display text-lg font-semibold">{recipe.time_minutes} min</div>
        </div>
        <div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Portioner</div>
          <div className="mt-1 font-display text-lg font-semibold">{recipe.servings}</div>
        </div>
        <div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Protein</div>
          <div className="mt-1 font-display text-lg font-semibold">
            {recipe.protein_source ? `${recipe.protein_grams ?? "–"} g` : "–"}
          </div>
        </div>
        <div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Kalorier</div>
          <div className="mt-1 font-display text-lg font-semibold">
            {recipe.calories_per_serving ? `${recipe.calories_per_serving} kcal` : "–"}
          </div>
        </div>
      </div>

      <p className="mt-4 text-sm text-muted-foreground">
        {recipe.source_url ? (
          <>
            Efter ett recept från{" "}
            <a
              href={recipe.source_url}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary underline underline-offset-4"
            >
              {recipe.source_name}
            </a>
          </>
        ) : (
          "Eget recept"
        )}
      </p>

      <div className="mt-10 grid gap-10 sm:grid-cols-[minmax(0,1fr)_1.4fr]">
        <section>
          <div className="flex items-center justify-between">
            <h2 className="text-xl">Ingredienser</h2>
            <div className="flex items-center gap-3 rounded-full border border-border px-4 py-1.5 text-sm">
              <button
                type="button"
                aria-label="Färre portioner"
                disabled={servings <= 1}
                onClick={() => setServings((s) => Math.max(1, s - 1))}
                className="text-lg font-semibold text-muted-foreground hover:text-foreground disabled:opacity-40"
              >
                −
              </button>
              <span className="font-display text-lg font-semibold">{servings}</span>
              <button
                type="button"
                aria-label="Fler portioner"
                disabled={servings >= 20}
                onClick={() => setServings((s) => Math.min(20, s + 1))}
                className="text-lg font-semibold text-muted-foreground hover:text-foreground disabled:opacity-40"
              >
                +
              </button>
              <span className="text-muted-foreground">port</span>
            </div>
          </div>
          <ul className="mt-4 space-y-2.5 text-sm">
            {recipe.ingredients.map((ing) => (
              <li key={ing.item} className="flex items-center gap-3 border-b border-border/60 pb-2.5">
                <span className="size-4 shrink-0 rounded-[3px] border-2 border-border" aria-hidden />
                <span className="flex-1">{ing.item}</span>
                <span className="text-muted-foreground">{scaleQty(ing.qty, factor)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="text-xl">Gör så här</h2>
          <ol className="mt-4 space-y-4 text-sm leading-relaxed">
            {recipe.steps.map((step, index) => (
              <li key={step} className="flex gap-3">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <RecipeNote recipeId={recipe.id} />
    </div>
  );
}
