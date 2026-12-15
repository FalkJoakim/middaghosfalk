import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";

import { addRecipient, generateWeek, removeRecipient, sendNewsletter } from "@/lib/menu.functions";
import { recipientsQuery, rulesQuery } from "@/lib/queries";
import { WEEKDAY_NAMES } from "@/lib/menu-rules";
import { formatWeekRange, mondayOf, nextMondayOf, weekAfterNextMondayOf } from "@/lib/menu-types";
import { weekQuery } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { RulesEditor } from "@/components/RulesEditor";
import { HouseholdAccess } from "@/components/HouseholdAccess";
import { NewsletterPreview } from "@/components/NewsletterPreview";
import { NewsletterSettings } from "@/components/NewsletterSettings";

export const Route = createFileRoute("/_authenticated/installningar")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Inställningar och utskick – Middag hos Falk" },
      {
        name: "description",
        content:
          "Generera en ny veckomeny med AI eller egna recept och hantera vilka mejladresser som får måndagsutskicket.",
      },
      { property: "og:title", content: "Inställningar och utskick – Middag hos Falk" },
      {
        property: "og:description",
        content: "Generera ny veckomeny och hantera mottagare av måndagsmejlet.",
      },
    ],
  }),
  component: SettingsPage,
});

type Target = "current" | "next" | "draft";

function weekStartFor(target: Target): string {
  const now = new Date();
  if (target === "current") return mondayOf(now);
  if (target === "next") return nextMondayOf(now);
  return weekAfterNextMondayOf(now);
}

function SettingsPage() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const generate = useServerFn(generateWeek);
  const add = useServerFn(addRecipient);
  const remove = useServerFn(removeRecipient);
  const sendNow = useServerFn(sendNewsletter);

  const [useAi, setUseAi] = useState(true);
  const [preferences, setPreferences] = useState("");
  const [target, setTarget] = useState<Target>("current");
  const [email, setEmail] = useState("");

  const recipients = useQuery(recipientsQuery());
  const rules = useQuery(rulesQuery());
  const sendDayLabel = rules.data
    ? rules.data.newsletter_enabled === false
      ? "Veckobrevet är avstängt – inga mejl skickas"
      : `Varje ${(WEEKDAY_NAMES[rules.data.newsletter_weekday] ?? "lördag").toLowerCase()} klockan ${String(
          rules.data.newsletter_hour,
        ).padStart(2, "0")}.00`
    : "Vid vald tidpunkt varje vecka";
  const targetWeek = useQuery(weekQuery(weekStartFor(target)));
  const isLocked = targetWeek.data?.status === "locked";

  const generateMutation = useMutation({
    mutationFn: () =>
      generate({
        data: {
          weekStart: weekStartFor(target),
          useAi,
          preferences: preferences.trim(),
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["week"] });
      queryClient.invalidateQueries({ queryKey: ["recipes"] });
      // Router-loadern cachar veckan – tvinga om den så startsidan visar nya menyn.
      void router.invalidate();
      toast.success("Ny veckomeny klar");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const addMutation = useMutation({
    mutationFn: (value: string) => add({ data: { email: value } }),
    onSuccess: (data) => {
      queryClient.setQueryData(["recipients"], data);
      setEmail("");
      toast.success("Mottagare tillagd");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: (data) => {
      queryClient.setQueryData(["recipients"], data);
      toast.success("Mottagare borttagen");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const sendMutation = useMutation({
    mutationFn: () => {
      if (!window.confirm(`Skicka ett nytt veckobrev för ${formatWeekRange(nextMondayOf(new Date()))} till alla mottagare?`)) {
        return Promise.resolve({ sent: 0, total: 0, skipped: "Avbrutet." });
      }
      return sendNow({ data: { weekStart: nextMondayOf(new Date()) } });
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["recipients"] });
      if (result.skipped) {
        toast.error(result.skipped);
      } else {
        toast.success(`Veckobrev skickat till ${result.sent} mottagare`);
      }
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-12">
      <p className="eyebrow">Planering</p>
      <h1 className="mt-3 text-4xl">Inställningar</h1>

      <section className="card-warm mt-10 space-y-5 p-6">
        <div>
          <h2 className="text-xl">Generera veckomeny</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Sju middagar plockas ur receptbanken. Med AI påslaget skapas dessutom tre nya recept
            som blandas in.
          </p>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-lg bg-secondary/60 px-4 py-3">
          <Label htmlFor="ai" className="text-sm font-medium">
            Komplettera med AI-genererade recept
          </Label>
          <Switch id="ai" checked={useAi} onCheckedChange={setUseAi} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="prefs">Önskemål för veckan</Label>
          <Textarea
            id="prefs"
            value={preferences}
            onChange={(event) => setPreferences(event.target.value)}
            placeholder="T.ex. mycket vego, snabb vardagsmat, inga nötter, budget"
            rows={3}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant={target === "current" ? "default" : "outline"}
            onClick={() => setTarget("current")}
            type="button"
          >
            Den här veckan
          </Button>
          <Button
            variant={target === "next" ? "default" : "outline"}
            onClick={() => setTarget("next")}
            type="button"
          >
            Nästa vecka
          </Button>
          <Button
            variant={target === "draft" ? "default" : "outline"}
            onClick={() => setTarget("draft")}
            type="button"
          >
            Utkastveckan
          </Button>
        </div>

        <p className="text-sm text-muted-foreground">
          {formatWeekRange(weekStartFor(target))} ·{" "}
          {targetWeek.data
            ? isLocked
              ? "Låst – stäng av låsningen under Veckobrevet för att ändra."
              : "Utkast – får ändras fram till lördagens utskick."
            : "Inte planerad än."}
        </p>

        <Button
          onClick={() => generateMutation.mutate()}
          disabled={generateMutation.isPending || isLocked}
          className="w-full sm:w-auto"
        >
          {generateMutation.isPending ? "Skapar meny…" : "Generera meny"}
        </Button>
      </section>

      <section className="card-warm mt-6 space-y-5 p-6">
        <div>
          <h2 className="text-xl">Veckobrevet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {sendDayLabel} skickas nästkommande veckas meny och inköpslista till de här adresserna,
            och en ny utkastvecka planeras.
          </p>
        </div>

        <NewsletterSettings />

        <Button
          variant="outline"
          className="w-full sm:w-auto"
          onClick={() => sendMutation.mutate()}
          disabled={sendMutation.isPending}
        >
          {sendMutation.isPending ? "Skickar…" : "Skicka nytt veckobrev nu"}
        </Button>

        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!email.includes("@")) {
              toast.error("Skriv en giltig mejladress");
              return;
            }
            addMutation.mutate(email);
          }}
        >
          <Input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="din@adress.se"
            className="min-w-56 flex-1"
          />
          <Button type="submit" disabled={addMutation.isPending}>
            Lägg till
          </Button>
        </form>

        <ul className="space-y-2 text-sm">
          {(recipients.data ?? []).map((recipient) => (
            <li
              key={recipient.id}
              className="flex items-center justify-between gap-3 border-b border-border/60 pb-2"
            >
              <span>{recipient.email}</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Ta bort ${recipient.email}`}
                onClick={() => removeMutation.mutate(recipient.id)}
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </li>
          ))}
          {recipients.data && recipients.data.length === 0 ? (
            <li className="text-muted-foreground">Inga mottagare tillagda än.</li>
          ) : null}
        </ul>
      </section>

      <NewsletterPreview />

      <RulesEditor />

      <HouseholdAccess />
    </div>
  );
}
