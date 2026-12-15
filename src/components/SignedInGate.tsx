import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Lock } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

/**
 * Visar barnen bara för inloggade. Utloggade ser ett kort som
 * förklarar att innehållet kräver inloggning.
 */
export function SignedInGate({
  children,
  message = "Nästa vecka är bara synlig för hushållet. Logga in för att planera i förväg.",
}: {
  children: ReactNode;
  message?: string;
}) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      setSignedIn(Boolean(session));
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (signedIn === null) return null;
  if (!signedIn) {
    return (
      <div className="card-warm mt-6 flex flex-col items-center gap-4 p-8 text-center">
        <Lock className="size-6 text-muted-foreground" aria-hidden />
        <p className="text-sm text-muted-foreground">{message}</p>
        <Button asChild variant="outline">
          <Link to="/auth">Logga in</Link>
        </Button>
      </div>
    );
  }
  return <>{children}</>;
}
