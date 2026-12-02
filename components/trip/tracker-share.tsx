"use client";

import { useState, useTransition } from "react";
import { Loader2, MapPin, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { useVehicleSharing } from "@/lib/tracking/use-vehicle-sharing";
import { Button } from "@/components/ui/button";
import { SharingIndicator } from "@/components/trip/sharing-indicator";

/** Tracker consent + manual sharing. The tracker cannot change the trip lifecycle. */
export function TrackerShare({
  tripId,
  active,
  initialConsent,
}: {
  tripId: string;
  active: boolean;
  initialConsent: boolean;
}) {
  const t = useTranslations("driver");
  const [consent, setConsent] = useState(initialConsent);
  const [enabled, setEnabled] = useState(false);
  const [pending, startTransition] = useTransition();
  const sharing = useVehicleSharing({ tripId, active, enabled: consent && enabled });

  const accept = () => {
    startTransition(async () => {
      const supabase = getBrowserSupabase();
      const { error } = await supabase.rpc("give_consent");
      if (error) {
        toast.error(t("noPermission"));
        return;
      }
      setConsent(true);
      setEnabled(true);
      toast.success(t("consentAccept"));
    });
  };

  if (!active) {
    return (
      <p className="rounded-lg border border-border bg-muted/60 p-3 text-sm text-muted-foreground">
        {t("tripNotStarted")}
      </p>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex items-start gap-2">
        <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
        <div>
          <p className="font-semibold">{t("shareBusLocation")}</p>
          <p className="text-sm text-muted-foreground">{t("trackerIntro")}</p>
        </div>
      </div>

      {!consent ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">{t("consentBody1")}</p>
          <p className="text-sm text-muted-foreground">{t("consentBody2")}</p>
          <Button onClick={accept} disabled={pending} className="w-full">
            {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ShieldCheck className="h-4 w-4" aria-hidden />}
            {t("consentAccept")}
          </Button>
        </div>
      ) : !enabled ? (
        <Button onClick={() => setEnabled(true)} className="w-full">
          {t("shareBusLocation")}
        </Button>
      ) : null}

      {consent && enabled ? <SharingIndicator state={sharing} /> : null}
    </div>
  );
}
