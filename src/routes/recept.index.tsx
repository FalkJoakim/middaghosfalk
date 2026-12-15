import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Clock, Heart, NotebookPen, Search, Users } from "lucide-react";

import { favoriteNotesQuery, favoritesQuery, recipesQuery } from "@/lib/queries";
import { useSignedIn } from "@/lib/use-signed-in";
import { recipeCategory } from "@/lib/menu-types";
import { FavoriteButton } from "@/components/FavoriteButton";


export const Route = createFileRoute("/recept/")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Receptbanken – Middag hos Falk" },
      {
        name: "description",
        content:
          "Hushållets favoritmarkerade recept – egna, AI-genererade och externa – samlade på ett ställe.",
      },
      { property: "og:title", content: "Receptbanken – Middag hos Falk" },
      {
        property: "og:description",
        content: "Hushållets favoritmarkerade recept, samlade på ett ställe.",
      },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(recipesQuery()),
      context.queryClient.ensureQueryData({ ...favoritesQuery(), revalidateIfStale: true }),
    ]),
  component: RecipesPage,
});

function RecipesPage() {
  const { data: recipes } = useSuspenseQuery(recipesQuery());
  const { data: favoriteIds } = useSuspenseQuery(favoritesQuery());
  const signedIn = useSignedIn();
  const { data: notes = {} } = useQuery(favoriteNotesQuery(signedIn));
  const favorites = recipes.filter((r) => favoriteIds.includes(r.id));
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const counts = new Map<string, { color: string; n: number }>();
  for (const r of favorites) {
    const c = recipeCategory(r);
    const prev = counts.get(c.label);
    counts.set(c.label, { color: c.color, n: (prev?.n ?? 0) + 1 });
  }
  const q = query.trim().toLowerCase();
  const shown = favorites.filter((r) => {
    if (category && recipeCategory(r).label !== category) return false;
    if (!q) return true;
    const hay = [r.title, r.description, ...r.ingredients.map((i) => i.item)].join(" ").toLowerCase();
    return hay.includes(q);
  });
  const chip = (active: boolean) =>
    `inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors ${
      active
        ? "border-foreground bg-foreground text-background"
        : "border-border bg-paper text-foreground hover:bg-secondary"
    }`;

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8 lg:py-12">
      <p className="eyebrow">{favorites.length} favoriter</p>
      <h1 className="mt-3 text-4xl">Receptbanken</h1>
      <p className="mt-4 max-w-2xl text-lg italic text-muted-foreground">
        Här samlas recepten som är hjärtmarkerade, för att lätt kunna gå tillbaka till rätter man gillat.
      </p>

      {favorites.length === 0 ? (
        <div className="card-warm mt-10 flex flex-col items-center gap-3 p-10 text-center">
          <Heart className="size-8 text-muted-foreground" aria-hidden />
          <p className="text-lg">Inga favoriter ännu</p>
          <p className="max-w-md text-sm text-muted-foreground">
            Tryck på hjärtat på ett recept i veckomenyn för att spara det här.
          </p>
        </div>
      ) : (
        <>
        <div className="mt-8 flex flex-col gap-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Sök rätt eller ingrediens, t.ex. halloumi"
              className="h-11 w-full rounded-full border border-border bg-paper pl-11 pr-4 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={chip(category === null)} onClick={() => setCategory(null)}>
              Alla <span className="opacity-60">{favorites.length}</span>
            </button>
            {[...counts.entries()].map(([label, { color, n }]) => (
              <button
                key={label}
                type="button"
                className={chip(category === label)}
                onClick={() => setCategory(category === label ? null : label)}
              >
                <span className="size-2 rounded-full" style={{ backgroundColor: color }} aria-hidden />
                {label} <span className="opacity-60">{n}</span>
              </button>
            ))}
          </div>
        </div>
        {shown.length === 0 ? (
          <p className="mt-8 text-muted-foreground">Inga recept matchar – prova en annan kategori eller sökning.</p>
        ) : (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((recipe) => {
            const cat = recipeCategory(recipe);
            return (
              <li key={recipe.id} className="relative">
                <FavoriteButton
                  recipeId={recipe.id}
                  size="sm"
                  className="absolute right-3 top-3 z-10 bg-paper/80"
                />
                <Link
                  to="/recept/$id"
                  params={{ id: recipe.id }}
                  className="card-warm flex h-full flex-col gap-2 p-5 transition duration-200 hover:-translate-y-0.5 hover:shadow-lifted"
                >
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: cat.color }}
                      aria-hidden
                    />
                    {cat.label}
                  </div>
                  <h2 className="pr-8 font-display text-xl leading-snug">{recipe.title}</h2>
                  <p className="text-sm text-muted-foreground">{recipe.description}</p>
                  {notes[recipe.id] ? (
                    <p className="flex gap-2 rounded-lg bg-secondary/60 p-3 text-sm leading-relaxed">
                      <NotebookPen className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                      <span className="line-clamp-3">{notes[recipe.id]}</span>
                    </p>
                  ) : null}

                  <div className="mt-auto flex flex-wrap items-center gap-3 pt-3 text-sm text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="size-4" aria-hidden />
                      {recipe.time_minutes} min
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="size-4" aria-hidden />
                      {recipe.servings} port
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
        )}
        </>
      )}
    </div>
  );
}
