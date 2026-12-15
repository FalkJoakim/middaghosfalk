import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { GripVertical } from "lucide-react";


import { updateRules } from "@/lib/menu.functions";
import { rulesQuery } from "@/lib/queries";
import { DEFAULT_RULES, WEEKDAY_NAMES, type AllowedSource, type HouseholdRules } from "@/lib/menu-rules";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

const NUMBER_FIELDS: { key: keyof HouseholdRules; label: string; hint?: string }[] = [
  { key: "min_protein_grams", label: "Minsta protein per portion (g)" },
  { key: "dinners_per_week", label: "Antal middagar per vecka" },
  { key: "min_vegetarian_per_week", label: "Minst antal vegetariska rätter" },
  {
    key: "max_external_recipes",
    label: "Recept från källor, högst",
    hint: "Tak för länkade recept från godkända sajter (ICA, Arla, Coop …)",
  },
  {
    key: "max_ai_recipes",
    label: "AI-genererade recept, högst",
    hint: "Tak för recept som AI:n skriver själv och sparar i receptbanken",
  },
  {
    key: "max_favorite_recipes",
    label: "Hjärtmarkerade recept, högst",
    hint: "Tak för hur många dagar som återanvänder tidigare favoriter (0 = av)",
  },
  {
    key: "max_fish_per_week",
    label: "Fiskrätter per vecka, högst",
    hint: "Tak för antal rätter med fisk eller skaldjur (lax, torsk, räkor …) – 0 = ingen fisk",
  },
  {
    key: "max_same_protein_per_week",
    label: "Samma protein, högst",
    hint: "Variationstak – samma proteinkälla (t.ex. kyckling, linser) får högst förekomma så här många gånger i veckan (0 = ingen gräns)",
  },
  {
    key: "target_calories_per_serving",
    label: "Önskad kalori per måltid (kcal)",
    hint: "Riktvärde per portion som rätterna ska landa nära – ingen hård gräns (0 = inget riktvärde)",
  },
  {
    key: "max_calories_per_serving",
    label: "Kalorier per portion, högst",
    hint: "Tak för energi per portion i kcal – ingen rätt får ligga över (0 = ingen gräns)",
  },

  {
    key: "low_calorie_threshold",
    label: "Lågkalori under (kcal)",
    hint: "En rätt räknas som lågkalori när den ligger under så här många kcal per portion",
  },
  {
    key: "min_low_calorie_per_week",
    label: "Lågkalorirätter per vecka, minst",
    hint: "Så här många av veckans rätter ska vara lågkalori (0 = inget krav)",
  },
  { key: "default_servings", label: "Portioner per rätt" },
  { key: "weekday_min_minutes", label: "Vardag, kortaste tid (min)" },
  { key: "weekday_max_minutes", label: "Vardag, längsta tid (min)" },
  { key: "weekend_start_day", label: "Helgen börjar dag", hint: "0 = måndag, 4 = fredag" },
];
/**
 * Ger en giltig visningsordning: sparade nycklar först (i sparad ordning),
 * därefter eventuella nya fält som saknas i den sparade listan.
 */
function sortKeys(saved: string[]): string[] {
  const all = NUMBER_FIELDS.map((f) => String(f.key));
  const valid = saved.filter((k) => all.includes(k));
  return [...valid, ...all.filter((k) => !valid.includes(k))];
}


function listToText(values: string[]): string {
  return values.join(", ");
}

function textToList(value: string): string[] {
  return value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

/** Källorna som en radbrytnings-/semikolonseparerad lista av domäner. */
function sourcesToText(sources: AllowedSource[]): string {
  return sources.flatMap((s) => s.domains).join("\n");
}

/** Härleder ett visningsnamn från en domän: "portionenundertian.se" → "Portionenundertian". */
function nameFromDomain(domain: string): string {
  const base = domain.replace(/^www\./, "").split(".")[0] ?? domain;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

/** Tolkar det fria källfältet: en domän per rad eller semikolon, tomma rader ignoreras. */
function textToSources(value: string): AllowedSource[] {
  const domains = value
    .split(/[;\n]+/)
    .map((v) => v.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
    .filter(Boolean);
  const unique = [...new Set(domains)];
  return unique.map((domain) => ({ name: nameFromDomain(domain), domains: [domain] }));
}

export function RulesEditor() {
  const queryClient = useQueryClient();
  const save = useServerFn(updateRules);
  const rules = useQuery(rulesQuery());

  const [draft, setDraft] = useState<HouseholdRules>(DEFAULT_RULES);
  const [forbiddenText, setForbiddenText] = useState(listToText(DEFAULT_RULES.forbidden_ingredients));
  /**
   * Godkända källor som fritext – en domän per rad (eller separerade med semikolon).
   * Texten hålls rå medan man skriver och tolkas först vid sparning.
   */
  const [sourcesText, setSourcesText] = useState<string>(sourcesToText(DEFAULT_RULES.allowed_sources));

  useEffect(() => {
    if (!rules.data) return;
    setDraft(rules.data);
    setForbiddenText(listToText(rules.data.forbidden_ingredients));
    setSourcesText(sourcesToText(rules.data.allowed_sources));
  }, [rules.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      save({
        data: {
          // Veckobrevets inställningar sparas separat under kortet Veckobrevet.
          ...Object.fromEntries(
            Object.entries(draft).filter(
              ([key]) =>
                !["lock_weeks", "newsletter_enabled", "newsletter_weekday", "newsletter_hour"].includes(key),
            ),
          ),
          field_order: orderRef.current,

          forbidden_ingredients: textToList(forbiddenText),
          // Tolka källfältet: en domän per rad/semikolon, namn härleds automatiskt.
          allowed_sources: textToSources(sourcesText),
        },
      }),

    onSuccess: (data) => {
      queryClient.setQueryData(["rules"], data);
      toast.success("Regelverket sparat");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  // --- Dra-och-släpp-ordning för talfälten ---------------------------------
  const [order, setOrder] = useState<string[]>(() => sortKeys([]));
  const [dragging, setDragging] = useState<string | null>(null);
  const dragFrom = useRef<number | null>(null);

  useEffect(() => {
    const next = sortKeys(rules.data?.field_order ?? []);
    setOrder(next);
    orderRef.current = next;
  }, [rules.data]);


  const orderedFields = useMemo(
    () =>
      order
        .map((key) => NUMBER_FIELDS.find((f) => f.key === key))
        .filter(Boolean) as typeof NUMBER_FIELDS,
    [order],
  );

  /** Summan av maxtaken för recepttyperna – måste täcka veckans middagar. */
  const capTotal =
    Number(draft.max_external_recipes) + Number(draft.max_ai_recipes) + Number(draft.max_favorite_recipes);



  /** Flyttar ett fält och uppdaterar ordningen i UI:t direkt. */
  function moveField(from: number, to: number) {
    setOrder((prev) => {
      const next = [...prev];
      const moved = next.splice(from, 1)[0];
      if (!moved) return prev;
      next.splice(to, 0, moved);

      orderRef.current = next;
      return next;
    });
  }

  /** Sparar den nya ordningen i databasen (tyst, utan att röra övriga fält). */
  const orderRef = useRef<string[]>(order);
  const orderMutation = useMutation({
    mutationFn: (field_order: string[]) => save({ data: { field_order } }),
    onSuccess: (data) => queryClient.setQueryData(["rules"], data),
    onError: (error: Error) => toast.error(error.message),
  });

  function saveOrder(_current: string[]) {
    orderMutation.mutate(orderRef.current);
  }

  function setNumber(key: keyof HouseholdRules, value: string) {
    setDraft((prev) => ({ ...prev, [key]: Number(value) || 0 }));
  }



  return (
    <section className="card-warm mt-6 space-y-6 p-6">
      <div>
        <h2 className="text-xl">Regelverk</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Hushållets permanenta krav. De styr varje generering – önskemål för veckan läggs ovanpå,
          men får aldrig bryta mot dem.
        </p>
      </div>

      <div>
        <p className="mb-2 text-xs text-muted-foreground">
          Dra i handtaget för att ändra ordningen – den sparas automatiskt.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {orderedFields.map((field, index) => (
            <div
              key={field.key}
              draggable
              onDragStart={() => {
                dragFrom.current = index;
                setDragging(field.key);
              }}
              onDragOver={(event) => {
                event.preventDefault();
                if (dragFrom.current === null || dragFrom.current === index) return;
                moveField(dragFrom.current, index);
                dragFrom.current = index;
              }}
              onDrop={(event) => {
                event.preventDefault();
                dragFrom.current = null;
                setDragging(null);
                saveOrder(order);
              }}
              onDragEnd={() => {
                dragFrom.current = null;
                setDragging(null);
                saveOrder(order);
              }}
              className={`flex items-start gap-2 rounded-lg border border-transparent p-2 transition ${
                dragging === field.key ? "border-border bg-muted/60 opacity-70" : "hover:border-border/60"
              }`}
            >
              <button
                type="button"
                aria-label={`Flytta ${field.label}`}
                className="mt-7 cursor-grab text-muted-foreground active:cursor-grabbing"
              >
                <GripVertical className="size-4" aria-hidden />
              </button>
              <div className="flex-1 space-y-1.5">
                <Label htmlFor={field.key}>{field.label}</Label>
                <Input
                  id={field.key}
                  type="number"
                  inputMode="numeric"
                  value={String(draft[field.key] as number)}
                  onChange={(event) => setNumber(field.key, event.target.value)}
                />
                {field.hint ? <p className="text-xs text-muted-foreground">{field.hint}</p> : null}
              </div>
            </div>
          ))}
        </div>
        <p
          className={`mt-3 text-xs ${capTotal < draft.dinners_per_week ? "text-destructive" : "text-muted-foreground"}`}
        >
          Maxtak totalt: {draft.max_external_recipes} från källor + {draft.max_ai_recipes} AI-genererade +{" "}
          {draft.max_favorite_recipes} hjärtmarkerade = {capTotal} av {draft.dinners_per_week} middagar.
          {capTotal < draft.dinners_per_week
            ? " Taken räcker inte till hela veckan – höj något av dem."
            : " Veckan fylls i ordningen hjärtmarkerade → källor → AI-genererade, inom respektive tak."}
        </p>
      </div>




      <div className="space-y-1.5">
        <Label htmlFor="forbidden">Förbjudna ingredienser</Label>
        <Textarea
          id="forbidden"
          rows={3}
          value={forbiddenText}
          onChange={(event) => setForbiddenText(event.target.value)}
          placeholder="kalkon, champinjon, tofu, nötkött, lamm"
        />
        <p className="text-xs text-muted-foreground">
          Separera med komma. Gäller alla rätter – lägg här även kött som inte får förekomma.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="sources">Godkända receptkällor</Label>
        <Textarea
          id="sources"
          rows={6}
          value={sourcesText}
          onChange={(event) => setSourcesText(event.target.value)}
          placeholder={"ica.se\narla.se\ncoop.se"}
        />
        <p className="text-xs text-muted-foreground">
          En domän per rad (eller separera med semikolon). Namnet på källan härleds automatiskt från domänen.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="notes">Extra riktlinjer</Label>
        <Textarea
          id="notes"
          rows={4}
          value={draft.extra_notes}
          onChange={(event) => setDraft((prev) => ({ ...prev, extra_notes: event.target.value }))}
          placeholder="T.ex. matlådor på tisdagar, undvik starkt kryddat, gärna asiatiskt en gång i veckan"
        />
        <p className="text-xs text-muted-foreground">
          Fritext som alltid skickas med till genereringen.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
          {saveMutation.isPending ? "Sparar…" : "Spara regelverk"}
        </Button>
        <Button
          variant="outline"
          type="button"
          onClick={() => {
            setDraft(DEFAULT_RULES);
            setForbiddenText(listToText(DEFAULT_RULES.forbidden_ingredients));
            setSourcesText(sourcesToText(DEFAULT_RULES.allowed_sources));


          }}
        >
          Återställ standard
        </Button>
      </div>
    </section>
  );
}
