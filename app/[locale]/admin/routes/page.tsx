import { Map as MapIcon, Plus, Route as RouteIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { formatDistance } from "@/lib/format";
import { saveRouteAction } from "@/lib/actions/admin/master";
import { AdminFeedback } from "@/components/admin/feedback";
import { SubmitButton } from "@/components/admin/submit-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { EmptyState, PageHeader } from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function AdminRoutesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const session = await requireRole(locale, ["super_admin", "transport_admin"]);
  const t = await getTranslations({ locale, namespace: "admin" });
  const tc = await getTranslations({ locale, namespace: "common" });

  const [routeResult, officeResult, stopResult] = await Promise.all([
    session.supabase.from("routes").select("*").order("name"),
    session.supabase.from("offices").select("id, code, name, name_bn").eq("is_active", true).order("name"),
    session.supabase.from("stops").select("route_id").limit(2000),
  ]);

  const routes = routeResult.data ?? [];
  const offices = officeResult.data ?? [];
  const stopCounts = new Map<string, number>();
  for (const stop of stopResult.data ?? []) {
    stopCounts.set(stop.route_id, (stopCounts.get(stop.route_id) ?? 0) + 1);
  }
  const officeMap = new Map(offices.map((office) => [office.id, office]));

  return (
    <div className="space-y-4">
      <PageHeader title={t("routes")} description={t("routesSubtitle")} />
      <AdminFeedback locale={locale} saved={query.saved} error={query.error} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <Plus className="h-4 w-4" aria-hidden />
            {t("newRoute")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {offices.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noOffices")}</p>
          ) : (
            <form action={saveRouteAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <input type="hidden" name="locale" value={locale} />
              <Field label={t("routeCode")} htmlFor="code">
                <Input id="code" name="code" required maxLength={24} placeholder="R01" />
              </Field>
              <Field label={t("routeName")} htmlFor="name">
                <Input id="name" name="name" required maxLength={120} />
              </Field>
              <Field label={t("routeNameBn")} htmlFor="name_bn">
                <Input id="name_bn" name="name_bn" maxLength={120} />
              </Field>
              <Field label={t("destinationOffice")} htmlFor="destination_office_id">
                <Select id="destination_office_id" name="destination_office_id" required>
                  {offices.map((office) => (
                    <option key={office.id} value={office.id}>
                      {office.code} · {locale === "bn" && office.name_bn ? office.name_bn : office.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("direction")} htmlFor="direction">
                <Select id="direction" name="direction" defaultValue="to_office">
                  <option value="to_office">{t("directions.to_office")}</option>
                  <option value="from_office">{t("directions.from_office")}</option>
                </Select>
              </Field>
              <Field label={t("color")} htmlFor="color">
                <Input id="color" name="color" type="color" defaultValue="#0f766e" className="h-12 p-1" />
              </Field>
              <Field label={t("status")} htmlFor="status">
                <Select id="status" name="status" defaultValue="draft">
                  <option value="draft">{tc("inactive")}</option>
                  <option value="active">{tc("active")}</option>
                </Select>
              </Field>
              <div className="flex items-end sm:col-span-2 lg:col-span-3">
                <SubmitButton>
                  <Plus className="h-4 w-4" aria-hidden />
                  {tc("create")}
                </SubmitButton>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {routes.length === 0 ? (
        <EmptyState title={t("noRoutes")} description={t("routesSubtitle")} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {routes.map((route) => {
            const office = officeMap.get(route.destination_office_id);
            return (
              <li key={route.id}>
                <Link
                  href={`/admin/routes/${route.id}`}
                  className="block h-full rounded-xl border border-border bg-card p-4 transition-colors hover:bg-muted/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-white"
                      style={{ backgroundColor: route.color }}
                    >
                      <RouteIcon className="h-5 w-5" aria-hidden />
                    </span>
                    <Badge variant={route.status === "active" ? "success" : "muted"}>
                      {route.status === "active" ? tc("active") : route.status === "draft" ? tc("inactive") : route.status}
                    </Badge>
                  </div>
                  <p className="mt-2 truncate font-semibold">
                    {locale === "bn" && route.name_bn ? route.name_bn : route.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {route.code} · {office?.code ?? tc("notSet")}
                  </p>
                  <p className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
                    <span>{t("tripCount", { count: stopCounts.get(route.id) ?? 0 })}</span>
                    <span>{formatDistance(route.distance_m)}</span>
                    <span>{route.geometry_source}</span>
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <p className="flex items-center gap-1 text-xs text-muted-foreground">
        <MapIcon className="h-3.5 w-3.5" aria-hidden />
        {t("geometrySource")}: {t("scopeNote")}
      </p>
    </div>
  );
}
