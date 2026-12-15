import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";

import { addAllowedEmail, removeAllowedEmail } from "@/lib/menu.functions";
import { allowedEmailsQuery } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function HouseholdAccess() {
  const queryClient = useQueryClient();
  const add = useServerFn(addAllowedEmail);
  const remove = useServerFn(removeAllowedEmail);
  const [email, setEmail] = useState("");

  const allowed = useQuery(allowedEmailsQuery());

  const addMutation = useMutation({
    mutationFn: (value: string) => add({ data: { email: value } }),
    onSuccess: (data) => {
      queryClient.setQueryData(["allowed-emails"], data);
      setEmail("");
      toast.success("Adressen har tillgång till hushållet");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: (data) => {
      queryClient.setQueryData(["allowed-emails"], data);
      toast.success("Adressen togs bort");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <section className="card-warm mt-6 space-y-5 p-6">
      <div>
        <h2 className="text-xl">Hushållet</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Bara de här adresserna kommer åt regelverk, generering, veckobrev och mottagare. Alla i
          listan delar samma inställningar – logga in med varsitt konto, se samma sak.
        </p>
      </div>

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
          placeholder="maria@exempel.se"
          className="min-w-56 flex-1"
        />
        <Button type="submit" disabled={addMutation.isPending}>
          Ge tillgång
        </Button>
      </form>

      <ul className="space-y-2 text-sm">
        {(allowed.data ?? []).map((row) => (
          <li
            key={row.id}
            className="flex items-center justify-between gap-3 border-b border-border/60 pb-2"
          >
            <span>{row.email}</span>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Ta bort ${row.email}`}
              onClick={() => removeMutation.mutate(row.id)}
            >
              <Trash2 className="size-4" aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
