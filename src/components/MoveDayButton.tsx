import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeftRight } from "lucide-react";
import { toast } from "sonner";

import { swapMenuDays } from "@/lib/menu.functions";
import { DAY_NAMES } from "@/lib/menu-types";
import { weekQuery } from "@/lib/queries";
import { supabase } from "@/integrations/supabase/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

function useSignedIn() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      setSignedIn(Boolean(session));
    });
    return () => sub.subscription.unsubscribe();
  }, []);
  return signedIn;
}

/**
 * "Flytta till annan dag" – byter plats på denna dags recept och den valda
 * dagens recept. Recepten ändras inte, bara vilken dag de ligger på.
 */
export function MoveDayButton({
  weekStart,
  dayIndex,
  className,
}: {
  weekStart: string;
  dayIndex: number;
  className?: string;
}) {
  const signedIn = useSignedIn();
  const queryClient = useQueryClient();
  const swap = useServerFn(swapMenuDays);

  const mutation = useMutation({
    mutationFn: (otherDay: number) =>
      swap({ data: { weekStart, dayA: dayIndex, dayB: otherDay } }),
    onSuccess: (menu) => {
      queryClient.setQueryData(weekQuery(weekStart).queryKey, menu);
      toast.success("Dagarna har bytt plats");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (!signedIn) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Flytta till annan dag"
          title="Flytta till annan dag"
          disabled={mutation.isPending}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          className={cn(
            "inline-flex items-center justify-center rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-50",
            className,
          )}
        >
          <ArrowLeftRight className="size-5" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {DAY_NAMES.map((name, index) =>
          index === dayIndex ? null : (
            <DropdownMenuItem
              key={name}
              disabled={mutation.isPending}
              onSelect={(event) => {
                event.preventDefault();
                mutation.mutate(index);
              }}
            >
              Flytta till {name.toLowerCase()}
            </DropdownMenuItem>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
