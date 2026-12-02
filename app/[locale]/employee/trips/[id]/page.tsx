import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireSession } from "@/lib/auth/session";
import type { TripCard } from "@/types/trip";
import { LiveTracking } from "@/components/trip/live-tracking";

export const dynamic = "force-dynamic";

export default async function EmployeeTripPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const session = await requireSession(locale);
  const t = await getTranslations({ locale, namespace: "common" });

  const { data, error } = await session.supabase.rpc("get_my_trip", { p_trip_id: id });
  if (error || !data) notFound();

  const trip = data as unknown as TripCard;

  return (
    <div className="space-y-3">
      <Link
        href="/employee"
        className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        {t("back")}
      </Link>
      <LiveTracking
        initialTrip={trip}
        locale={locale}
        targetStopId={trip.my_stop_id ?? null}
        consentGiven={Boolean(session.profile.consent_at)}
      />
    </div>
  );
}
