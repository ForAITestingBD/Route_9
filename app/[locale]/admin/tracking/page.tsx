import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import type { LiveAdminTrip } from "@/types/trip";
import { AdminLiveMap } from "@/components/admin/live-map";
import { PageHeader } from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function AdminTrackingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await requireRole(locale, ["super_admin", "transport_admin"]);
  const t = await getTranslations({ locale, namespace: "admin" });

  const { data } = await session.supabase.rpc("get_admin_live_trips");
  const trips = (data ?? []) as unknown as LiveAdminTrip[];

  return (
    <div className="space-y-4">
      <PageHeader title={t("tracking")} description={t("trackingSubtitle")} />
      <AdminLiveMap locale={locale} initialTrips={trips} />
    </div>
  );
}
