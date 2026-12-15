import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { weekQuery } from "@/lib/queries";
import { mondayOf } from "@/lib/menu-types";
import { newsletterSubject, renderNewsletterHtml } from "@/lib/newsletter";
import { sendNewsletterTest } from "@/lib/menu.functions";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * Förhandsvisning av veckobrevet med testutskick.
 * Används under Inställningar – brevet byggs av veckans middagar och inköpslista.
 */
export function NewsletterPreview() {
  const weekStart = mondayOf(new Date());
  const menu = useQuery(weekQuery(weekStart));
  const [device, setDevice] = useState<"mobil" | "dator">("dator");
  const [testEmail, setTestEmail] = useState("");

  const html = useMemo(() => (menu.data ? renderNewsletterHtml(menu.data) : ""), [menu.data]);

  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (active && data.user?.email) setTestEmail((prev) => prev || data.user!.email!);
    });
    return () => {
      active = false;
    };
  }, []);

  const sendTest = useServerFn(sendNewsletterTest);
  const testMutation = useMutation({
    mutationFn: (email: string) => sendTest({ data: { email, weekStart } }),
    onSuccess: (result) => {
      if (result.skipped) toast.error(result.skipped);
      else toast.success(`Testmejl skickat till ${testEmail}`);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <section className="card-warm mt-6 space-y-5 p-6">
      <div>
        <h2 className="text-xl">Veckobrevet</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Så här ser brevet ut i inkorgen.
          {menu.data ? (
            <>
              {" "}
              Ämnesrad:{" "}
              <span className="text-foreground">{newsletterSubject(menu.data)}</span>
            </>
          ) : null}
        </p>
      </div>

      {menu.data ? (
        <>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant={device === "dator" ? "default" : "outline"}
              onClick={() => setDevice("dator")}
            >
              Datorvy
            </Button>
            <Button
              type="button"
              variant={device === "mobil" ? "default" : "outline"}
              onClick={() => setDevice("mobil")}
            >
              Mobilvy
            </Button>
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              const email = testEmail.trim();
              if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                toast.error("Skriv en giltig mejladress");
                return;
              }
              testMutation.mutate(email);
            }}
          >
            <h3 className="text-base font-medium">Testutskick</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Skickar brevet till en enda adress med ämnesraden märkt [TEST]. Mottagarlistan
              berörs inte.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Input
                type="email"
                value={testEmail}
                onChange={(event) => setTestEmail(event.target.value)}
                placeholder="din@adress.se"
                className="max-w-xs"
                aria-label="Mejladress för testutskick"
              />
              <Button type="submit" variant="outline" disabled={testMutation.isPending}>
                {testMutation.isPending ? "Skickar…" : "Skicka testmejl"}
              </Button>
            </div>
          </form>

          <div className="flex justify-center">
            <div
              className="w-full overflow-hidden rounded-xl border border-border/70 shadow-lifted"
              style={{ maxWidth: device === "mobil" ? 390 : 680 }}
            >
              <iframe
                title="Förhandsvisning av veckobrevet"
                srcDoc={html}
                className="h-[1100px] w-full border-0 bg-paper"
              />
            </div>
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          Det finns ingen meny för veckan ännu – generera en först, så byggs brevet av veckans
          middagar och inköpslistan.
        </p>
      )}
    </section>
  );
}
