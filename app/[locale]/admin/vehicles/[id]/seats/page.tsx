import { ArrowLeft, Armchair } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { AdminFeedback } from "@/components/admin/feedback";
import { SeatBuilder } from "@/components/admin/seat-builder";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/table";
import { defaultSeatLayout } from "@/lib/seat-layout";
import { parseSeatLayout } from "@/lib/validation/seat-layout";

export const dynamic = "force-dynamic";

export default async function AdminSeatBuilderPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { locale, id } = await params;
  const query = await searchParams;
  const session = await requireRole(locale, ["super_admin", "transport_admin"]);
  const t = await getTranslations({ locale, namespace: "admin" });
  const tc = await getTranslations({ locale, namespace: "common" });

  const { data: vehicle } = await session.supabase
    .from("vehicles")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!vehicle) notFound();

  const storedLayout = parseSeatLayout(vehicle.seat_layout, vehicle.capacity);
  const initialLayout = storedLayout ?? defaultSeatLayout(vehicle.capacity);

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("seatBuilder")}
        description={t("seatBuilderSubtitle")}
        action={
          <Link
            href="/admin/vehicles"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-semibold"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            {tc("back")}
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Armchair className="h-4 w-4 text-primary" aria-hidden />
        <span className="font-semibold">{vehicle.label}</span>
        <span className="text-muted-foreground">{vehicle.registration_number}</span>
        <Badge variant="muted">{t(`vehicleTypes.${vehicle.type}`)}</Badge>
        <Badge variant="outline">
          {tc("capacity")}: {vehicle.capacity}
        </Badge>
        <Badge variant={storedLayout ? "success" : "outline"}>
          {storedLayout ? t("customSeatPlan") : t("defaultSeatPlan")}
        </Badge>
      </div>

      <AdminFeedback locale={locale} saved={query.saved} error={query.error} />

      <SeatBuilder
        key={`${vehicle.id}:${vehicle.capacity}`}
        locale={locale}
        vehicleId={vehicle.id}
        capacity={vehicle.capacity}
        blockedSeats={vehicle.blocked_seats}
        initialLayout={initialLayout}
      />
    </div>
  );
}
