import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { replaceMenuDay } from "@/lib/menu.functions";
import { weekQuery } from "@/lib/queries";
import { supabase } from "@/integrations/supabase/client";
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

/** "Detta låter inte gott" – byter ut en dag mot ett nytt förslag. */
export function ReplaceDayButton({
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
  const replace = useServerFn(replaceMenuDay);

  const mutation = useMutation({
    mutationFn: () => replace({ data: { weekStart, dayIndex } }),
    onSuccess: (menu) => {
      queryClient.setQueryData(weekQuery(weekStart).queryKey, menu);
      toast.success("Dagen har bytts ut mot ett nytt förslag");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (!signedIn) return null;

  return (
    <button
      type="button"
      aria-label="Byt ut denna dag"
      title="Byt ut denna dag"
      disabled={mutation.isPending}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        mutation.mutate();
      }}
      className={cn(
        "inline-flex items-center justify-center rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-50",
        className,
      )}
    >
      <RefreshCw className={cn("size-5", mutation.isPending && "animate-spin")} aria-hidden />
    </button>
  );
}
