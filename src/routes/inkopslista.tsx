import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";

import { weekQuery } from "@/lib/queries";
import { buildShoppingList, mergeQuantities } from "@/lib/shopping";
import { formatWeekRange, mondayOf, nextMondayOf, seasonName } from "@/lib/menu-types";
import type { WeekMenu } from "@/lib/menu-types";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SignedInGate } from "@/components/SignedInGate";

export const Route = createFileRoute("/inkopslista")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Inköpslista för veckan – Middag hos Falk" },
      {
        name: "description",
        content:
          "Automatisk inköpslista sammanställd från veckans sju middagar, sorterad per avdelning i butiken.",
      },
      { property: "og:title", content: "Inköpslista för veckan – Middag hos Falk" },
      {
        property: "og:description",
        content: "Allt du behöver köpa för veckans middagar, sorterat per avdelning.",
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
  component: ShoppingListPage,
});

function ShoppingListPage() {
  const now = new Date();
  const { data: current } = useSuspenseQuery(weekQuery(mondayOf(now)));
  const { data: next } = useSuspenseQuery(weekQuery(nextMondayOf(now)));

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-8 lg:py-12">
      <p className="eyebrow">{seasonName(now)} · Handla</p>
      <h1 className="mt-3 text-4xl">Inköpslista</h1>
      <p className="mt-4 text-lg italic text-muted-foreground">
        Sammanställd från veckans sju middagar och sorterad efter avdelning.
      </p>

      <Tabs defaultValue="current" className="mt-8">
        <TabsList>
          <TabsTrigger value="current">Denna vecka</TabsTrigger>
          <TabsTrigger value="next">Nästa vecka</TabsTrigger>
        </TabsList>
        <TabsContent value="current">
          <ListView menu={current} />
        </TabsContent>
        <TabsContent value="next">
          <SignedInGate>
            <ListView menu={next} />
          </SignedInGate>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ListView({ menu }: { menu: WeekMenu | null }) {
  const groups = menu ? buildShoppingList(menu) : [];

  if (!menu || groups.length === 0) {
    return (
      <p className="card-warm mt-6 p-6 text-sm text-muted-foreground">
        Skapa en veckomeny först – då fylls listan automatiskt.
      </p>
    );
  }

  return (
    <>
      <p className="eyebrow mt-6">
        Vecka {menu.week_number} · {formatWeekRange(menu.week_start)}
      </p>
      <div className="mt-4 space-y-6">
        {groups.map((group) => (
          <section key={group.category} className="card-warm p-6">
            <h2 className="text-xl">{group.category}</h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              {group.lines.map((line) => (
                <li
                  key={line.item}
                  className="flex justify-between gap-4 border-b border-border/60 pb-2.5"
                >
                  <span>{line.item}</span>
                  <span className="text-right text-muted-foreground">
                    {mergeQuantities(line.quantities)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
