import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { NotebookPen } from "lucide-react";
import { toast } from "sonner";

import { favoriteNotesQuery } from "@/lib/queries";
import { saveFavoriteNote } from "@/lib/menu.functions";
import { useSignedIn } from "@/lib/use-signed-in";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

/**
 * Hushållets egna kommentarer om en rätt – t.ex. "stek halloumin i torr panna,
 * den fastnar i smör". Sparas tillsammans med favoritmarkeringen.
 * Visas bara för inloggade – anteckningarna är privata för hushållet.
 */
export function RecipeNote({ recipeId }: { recipeId: string }) {
  const signedIn = useSignedIn();
  const queryClient = useQueryClient();
  const { data: notes = {} } = useQuery(favoriteNotesQuery(signedIn));
  const saved = notes[recipeId] ?? "";
  const [draft, setDraft] = useState(saved);
  const [touched, setTouched] = useState(false);
  const save = useServerFn(saveFavoriteNote);

  useEffect(() => {
    if (!touched) setDraft(saved);
  }, [saved, touched]);

  const mutation = useMutation({
    mutationFn: () => save({ data: { recipeId, note: draft.trim() } }),
    onSuccess: (next) => {
      queryClient.setQueryData(favoriteNotesQuery().queryKey, next);
      void queryClient.invalidateQueries({ queryKey: ["favorites"] });
      setTouched(false);
      toast.success("Anteckningen är sparad");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (!signedIn) return null;

  return (
    <section className="card-warm mt-10 p-6">
      <h2 className="flex items-center gap-2 text-xl">
        <NotebookPen className="size-5 text-primary" aria-hidden />
        Våra anteckningar
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Vad funkade bra, vad gör vi annorlunda nästa gång?
      </p>
      <Textarea
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          setTouched(true);
        }}
        rows={4}
        maxLength={2000}
        placeholder="T.ex. stek halloumin i torr panna – den bränner lätt i smör."
        className="mt-4"
      />
      <div className="mt-3 flex items-center gap-3">
        <Button
          type="button"
          onClick={() => mutation.mutate()}
          disabled={mutation.isPending || draft.trim() === saved.trim()}
        >
          {mutation.isPending ? "Sparar…" : "Spara anteckning"}
        </Button>
        {draft.trim() !== saved.trim() ? (
          <button
            type="button"
            className="text-sm text-muted-foreground hover:text-foreground"
            onClick={() => {
              setDraft(saved);
              setTouched(false);
            }}
          >
            Ångra
          </button>
        ) : null}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        En anteckning sparar också rätten bland favoriterna.
      </p>
    </section>
  );
}
