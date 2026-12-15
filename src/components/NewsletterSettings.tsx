import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { updateRules } from "@/lib/menu.functions";
import { rulesQuery } from "@/lib/queries";
import { WEEKDAY_NAMES, type HouseholdRules } from "@/lib/menu-rules";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

/** Veckobrevets schema och låsning – sparas direkt vid ändring. */
export function NewsletterSettings() {
  const queryClient = useQueryClient();
  const save = useServerFn(updateRules);
  const rules = useQuery(rulesQuery());
  const r = rules.data;

  const mutation = useMutation({
    mutationFn: (patch: Partial<HouseholdRules>) => save({ data: patch }),
    onSuccess: (data) => {
      queryClient.setQueryData(["rules"], data);
      queryClient.invalidateQueries({ queryKey: ["week"] });
      toast.success("Veckobrevets inställningar sparade");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (!r) return null;
  const selectCls = "h-11 w-full rounded-md border border-input bg-background px-3 text-sm";

  return (
    <div className="space-y-4 rounded-lg border border-border/60 p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <Label htmlFor="newsletter_enabled">Skicka veckobrev automatiskt</Label>
          <p className="text-xs text-muted-foreground">
            Av = menyerna planeras som vanligt, men inget mejl går ut automatiskt.
          </p>
        </div>
        <Switch
          id="newsletter_enabled"
          checked={r.newsletter_enabled !== false}
          disabled={mutation.isPending}
          onCheckedChange={(v) => mutation.mutate({ newsletter_enabled: v })}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="newsletter_weekday">Dag</Label>
          <select
            id="newsletter_weekday"
            className={selectCls}
            value={String(r.newsletter_weekday ?? 5)}
            onChange={(e) => mutation.mutate({ newsletter_weekday: Number(e.target.value) })}
          >
            {WEEKDAY_NAMES.map((name, index) => (
              <option key={name} value={index}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="newsletter_hour">Klockslag (svensk tid)</Label>
          <select
            id="newsletter_hour"
            className={selectCls}
            value={String(r.newsletter_hour ?? 8)}
            onChange={(e) => mutation.mutate({ newsletter_hour: Number(e.target.value) })}
          >
            {Array.from({ length: 24 }, (_, hour) => (
              <option key={hour} value={hour}>
                {String(hour).padStart(2, "0")}.00
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-start justify-between gap-4 border-t border-border/60 pt-4">
        <div className="space-y-1">
          <Label htmlFor="lock_weeks">Lås veckan när veckobrevet skickats</Label>
          <p className="text-xs text-muted-foreground">
            Av = menyn går alltid att ändra, även efter utskick. Skicka sedan ett nytt brev med
            knappen nedan.
          </p>
        </div>
        <Switch
          id="lock_weeks"
          checked={r.lock_weeks !== false}
          disabled={mutation.isPending}
          onCheckedChange={(v) => mutation.mutate({ lock_weeks: v })}
        />
      </div>
    </div>
  );
}
