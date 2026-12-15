import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";

import { weekQuery } from "@/lib/queries";
import {
  DAY_ABBR,
  dayKey,
  dayNumber,
  todayKey,
  seasonName,
  recipeCategory,
  mondayOf,
  nextMondayOf,
  formatWeekRange,
} from "@/lib/menu-types";
import type { WeekMenu, Recipe } from "@/lib/menu-types";
import { buildShoppingList } from "@/lib/shopping";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FavoriteButton } from "@/components/FavoriteButton";
import { SignedInGate } from "@/components/SignedInGate";
import { ReplaceDayButton } from "@/components/ReplaceDayButton";
import { MoveDayButton } from "@/components/MoveDayButton";

const DAY_FULL = ["MÅNDAG", "TISDAG", "ONSDAG", "TORSDAG", "FREDAG", "LÖRDAG", "SÖNDAG"];

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Veckans meny – Middag hos Falk" },
      {
        name: "description",
        content:
          "Sju middagar för veckan med recept och färdig inköpslista. Ny meny och mejlutskick varje lördag.",
      },
      { property: "og:title", content: "Veckans meny – Middag hos Falk" },
      {
        property: "og:description",
        content: "Sju middagar för veckan med recept och färdig inköpslista.",
      },
    ],
  }),
  loader: async ({ context }) => {
    const now = new Date();
    await Promise.all([
      context.queryClient.ensureQueryData(weekQuery(mondayOf(now))),
      context.queryClient.ensureQueryData(weekQuery(nextMondayOf(now))),
    ]);
  },
  component: Index,
});

function sidesLine(recipe: Recipe): string {
  return recipe.ingredients
    .slice(0, 3)
    .map((i) => i.item.toLowerCase())
    .join(" · ");
}

function Index() {
  const now = new Date();
  const { data: current } = useSuspenseQuery(weekQuery(mondayOf(now)));
  const { data: next } = useSuspenseQuery(weekQuery(nextMondayOf(now)));
  const weekNumber = current?.week_number ?? 1;

  return (
    <Tabs defaultValue="current" className="mx-auto w-full max-w-6xl px-5 py-8 lg:py-16">
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_1.7fr] lg:gap-16">
        <div className="lg:sticky lg:top-8 lg:self-start">
          <p className="eyebrow font-semibold text-primary">
            {seasonName(now)} · Vecka {weekNumber}
          </p>
          <h1 className="mt-3 text-5xl leading-[1.02] font-semibold sm:text-6xl">
            Veckans middagar
          </h1>
          <p className="mt-5 font-display text-xl italic text-muted-foreground">
            Sju middagar, en inköpslista – och en fråga mindre vid spisen.
          </p>

          <div className="mt-7 flex items-center gap-3">
            <Button asChild size="lg" className="flex-1 lg:hidden">
              <Link to="/inkopslista">
                Inköpslistan
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </Button>
            <TabsList>
              <TabsTrigger value="current">
                Denna<span className="hidden lg:inline">&nbsp;vecka</span>
              </TabsTrigger>
              <TabsTrigger value="next">
                Nästa<span className="hidden lg:inline">&nbsp;vecka</span>
              </TabsTrigger>
            </TabsList>
          </div>
          {current && (
            <p className="mt-4 text-sm text-muted-foreground">
              {formatWeekRange(current.week_start)}
            </p>
          )}

          <ShoppingCard menu={current} />
        </div>

        <div className="mt-8 lg:mt-0">
          <TabsContent value="current">
            <WeekView menu={current} />
          </TabsContent>
          <TabsContent value="next">
            <SignedInGate>
              <WeekView menu={next} isNext />
            </SignedInGate>
          </TabsContent>
        </div>
      </div>
    </Tabs>
  );
}

function ShoppingCard({ menu }: { menu: WeekMenu | null }) {
  if (!menu) return null;
  const groups = buildShoppingList(menu);
  const total = groups.reduce((n, g) => n + g.lines.length, 0);
  return (
    <div className="card-warm mt-10 hidden p-7 lg:block">
      <h2 className="text-2xl">Inköpslistan</h2>
      <p className="mt-3 text-muted-foreground">
        {total} varor för hela veckan, sorterade efter avdelning.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {groups.map((g) => (
          <span
            key={g.category}
            className="rounded-full bg-secondary/70 px-3 py-1 text-sm text-secondary-foreground"
          >
            {g.category} {g.lines.length}
          </span>
        ))}
      </div>
      <Button asChild size="lg" className="mt-6 w-full">
        <Link to="/inkopslista">
          Öppna inköpslistan
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </Button>
    </div>
  );
}

function WeekView({ menu, isNext }: { menu: WeekMenu | null; isNext?: boolean }) {
  if (!menu) {
    return (
      <div className="card-warm mt-6 p-8 text-center">
        <h2 className="text-xl">
          {isNext ? "Nästa vecka är inte planerad ännu" : "Ingen meny för den här veckan"}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Skapa veckan under Inställningar – välj om den ska fyllas med egna recept eller
          kompletteras med nya AI-förslag.
        </p>
      </div>
    );
  }

  const today = todayKey();

  return (
    <div className="border-t border-border">
      {menu.days.map((day) => {
        const isToday = dayKey(menu.week_start, day.day_index) === today;
        const cat = recipeCategory(day.recipe);
        const dateNum = dayNumber(menu.week_start, day.day_index);
        const sides = sidesLine(day.recipe);

        const actions = (
          <div className="flex shrink-0 items-center gap-1">
            {isNext && menu.status !== "locked" ? (
              <>
                <MoveDayButton weekStart={menu.week_start} dayIndex={day.day_index} />
                <ReplaceDayButton weekStart={menu.week_start} dayIndex={day.day_index} />
              </>
            ) : null}
            <FavoriteButton recipeId={day.recipe.id} />
          </div>
        );

        const meta = (
          <span className="inline-flex items-center gap-2">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: cat.color }}
              aria-hidden
            />
            {cat.label}
          </span>
        );

        return (
          <div
            key={day.day_index}
            className={
              isToday
                ? "my-3 flex gap-5 rounded-2xl bg-foreground p-5 text-background sm:p-6"
                : "flex gap-5 border-b border-border px-2 py-6 sm:px-6"
            }
          >
            <div className="w-14 shrink-0 text-center lg:w-20 lg:text-left">
              <div
                className={`text-[0.7rem] font-semibold tracking-[0.14em] ${
                  isToday ? "text-primary-foreground/70" : "text-muted-foreground"
                }`}
              >
                <span className="lg:hidden">{DAY_ABBR[day.day_index]}</span>
                <span className="hidden lg:inline">{DAY_FULL[day.day_index]}</span>
              </div>
              <div className="font-display text-4xl font-semibold leading-none">{dateNum}</div>
            </div>
            <div className="min-w-0 flex-1">
              {isToday && (
                <div className="mb-1 text-[0.7rem] font-semibold tracking-[0.16em] text-primary-foreground/70">
                  I KVÄLL
                </div>
              )}
              <Link to="/recept/$id" params={{ id: day.recipe.id }} className="block">
                <h2
                  className={`font-display text-2xl leading-snug ${
                    isToday ? "hover:underline" : "hover:text-primary"
                  }`}
                >
                  {day.recipe.title}
                </h2>
              </Link>
              {sides && (
                <p
                  className={`mt-1 ${isToday ? "opacity-75" : "text-muted-foreground"}`}
                >
                  {sides}
                </p>
              )}
              <div
                className={`mt-2 flex items-center gap-4 text-sm lg:hidden ${
                  isToday ? "" : "text-foreground/80"
                }`}
              >
                {meta}
                <span>{day.recipe.time_minutes} min</span>
              </div>
            </div>
            <div className="hidden shrink-0 flex-col items-end gap-1 text-sm lg:flex">
              {meta}
              <span>{day.recipe.time_minutes} min</span>
            </div>
            {actions}
          </div>
        );
      })}
    </div>
  );
}
