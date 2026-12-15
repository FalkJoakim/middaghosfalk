import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Heart } from "lucide-react";
import { toast } from "sonner";

import { favoritesQuery } from "@/lib/queries";
import { toggleFavorite } from "@/lib/menu.functions";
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

export function FavoriteButton({
  recipeId,
  size = "md",
  className,
}: {
  recipeId: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const signedIn = useSignedIn();
  const queryClient = useQueryClient();
  const { data: favorites = [] } = useQuery(favoritesQuery());
  const isFavorite = favorites.includes(recipeId);
  const toggle = useServerFn(toggleFavorite);

  const mutation = useMutation({
    mutationFn: () => toggle({ data: { recipeId } }),
    onMutate: async () => {
      await queryClient.cancelQueries(favoritesQuery());
      const previous = queryClient.getQueryData<string[]>(favoritesQuery().queryKey) ?? [];
      queryClient.setQueryData<string[]>(
        favoritesQuery().queryKey,
        previous.includes(recipeId)
          ? previous.filter((id) => id !== recipeId)
          : [...previous, recipeId],
      );
      return { previous };
    },
    onSuccess: (ids) => {
      queryClient.setQueryData(favoritesQuery().queryKey, ids);
      toast.success(ids.includes(recipeId) ? "Sparad som favorit" : "Borttagen från favoriter");
    },
    onError: (error: Error, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(favoritesQuery().queryKey, context.previous);
      }
      toast.error(error.message);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: favoritesQuery().queryKey });
    },
  });

  const iconClass = cn(
    size === "sm" ? "size-4" : "size-5",
    isFavorite ? "fill-primary text-primary" : "text-muted-foreground",
  );

  if (!signedIn) {
    if (!isFavorite) return null;
    return (
      <span className={cn("inline-flex items-center", className)} title="Hushållets favorit">
        <Heart className={iconClass} aria-hidden />
        <span className="sr-only">Favorit</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={isFavorite}
      aria-label={isFavorite ? "Ta bort favoritmarkering" : "Markera som favorit"}
      disabled={mutation.isPending}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        mutation.mutate();
      }}
      className={cn(
        "inline-flex items-center justify-center rounded-full p-1.5 transition-colors hover:bg-secondary disabled:opacity-50",
        className,
      )}
    >
      <Heart className={iconClass} aria-hidden />
    </button>
  );
}
