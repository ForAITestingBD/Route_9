import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireSession } from "@/lib/auth/session";
import type { ManifestRow, TripCard } from "@/types/trip";
import { DriverTrip } from "@/components/driver/driver-trip";

export const dynamic = "force-dynamic";

export default async function DriverTripPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const session = await requireSession(locale);
  const t = await getTranslations({ locale, namespace: "driver" });

  const { data, error } = await session.supabase.rpc("get_my_trip", { p_trip_id: id });
  if (error || !data) notFound();

  const trip = data as unknown as TripCard;

  let manifest: ManifestRow[] = [];
  if (trip.can_manage) {
    const { data: manifestData } = await session.supabase.rpc("get_trip_manifest", {
      p_trip_id: id,
    });
    if (manifestData) manifest = manifestData as unknown as ManifestRow[];
  }

  return (
    <div className="space-y-3">
      <Link
        href="/driver"
        className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        {t("backToDashboard")}
      </Link>
      <DriverTrip
        initialTrip={trip}
        manifest={manifest}
        consentGiven={Boolean(session.profile.consent_at)}
        locale={locale}
      />
    </div>
  );
}
