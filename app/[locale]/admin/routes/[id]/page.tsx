import { notFound } from "next/navigation";
import { ArrowLeft, GitBranch, MapPin, RefreshCw } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { formatDistance } from "@/lib/format";
import { geometryToLngLat } from "@/types/trip";
import {
  cloneReverseRouteAction,
  deleteStopAction,
  recalcRouteAction,
  saveRouteAction,
  saveStopAction,
  setRouteStatusAction,
} from "@/lib/actions/admin/master";
import { AdminFeedback } from "@/components/admin/feedback";
import { ConfirmSubmit, SubmitButton } from "@/components/admin/submit-button";
import { TripMap } from "@/components/map";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { EmptyState, PageHeader, Table, TableWrap, Td, Th } from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function AdminRouteDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ edit?: string; saved?: string; error?: string; geo?: string }>;
}) {
  const { locale, id } = await params;
  const query = await searchParams;
  const session = await requireRole(locale, ["super_admin", "transport_admin"]);
  const t = await getTranslations({ locale, namespace: "admin" });
  const tc = await getTranslations({ locale, namespace: "common" });

  const { data: route } = await session.supabase.from("routes").select("*").eq("id", id).maybeSingle();
  if (!route) notFound();

  const [stopsResult, officesResult] = await Promise.all([
    session.supabase.from("stops").select("*").eq("route_id", id).order("sequence"),
    session.supabase.from("offices").select("id, code, name, name_bn").eq("is_active", true).order("name"),
  ]);

  const stops = stopsResult.data ?? [];
  const offices = officesResult.data ?? [];
  const geometry = geometryToLngLat(route.geometry);
  const editingStop = query.edit ? stops.find((stop) => stop.id === query.edit) : null;
  const routeName = locale === "bn" && route.name_bn ? route.name_bn : route.name;
  const nextSequence = stops.length > 0 ? Math.max(...stops.map((stop) => stop.sequence)) + 1 : 1;

  return (
    <div className="space-y-4">
      <Link href="/admin/routes" className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        {tc("back")}
      </Link>

      <PageHeader
        title={routeName}
        description={`${route.code} · ${route.direction === "to_office" ? t("directions.to_office") : t("directions.from_office")} · ${formatDistance(route.distance_m)}`}
        action={
          <Badge variant={route.status === "active" ? "success" : "muted"}>
            {route.status === "active" ? tc("active") : route.status}
          </Badge>
        }
      />

      <AdminFeedback locale={locale} saved={query.saved} error={query.error} count={query.geo} />

      <div className="flex flex-wrap gap-2">
        <form action={recalcRouteAction}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="route_id" value={route.id} />
          <SubmitButton variant="outline" size="sm">
            <RefreshCw className="h-4 w-4" aria-hidden />
            {t("recalcGeometry")}
          </SubmitButton>
        </form>
        <form action={cloneReverseRouteAction}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="route_id" value={route.id} />
          <ConfirmSubmit
            variant="outline"
            size="sm"
            message={`${t("cloneReverse")}?`}
          >
            <GitBranch className="h-4 w-4" aria-hidden />
            {t("cloneReverse")}
          </ConfirmSubmit>
        </form>
        <form action={setRouteStatusAction}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="route_id" value={route.id} />
          <input type="hidden" name="status" value={route.status === "active" ? "archived" : "active"} />
          <SubmitButton variant={route.status === "active" ? "ghost" : "default"} size="sm">
            {route.status === "active" ? t("archive") : t("publish")}
          </SubmitButton>
        </form>
      </div>

      <TripMap
        geometry={geometry}
        stops={stops.map((stop) => ({
          id: stop.id,
          name: locale === "bn" && stop.name_bn ? stop.name_bn : stop.name,
          latitude: stop.latitude,
          longitude: stop.longitude,
          sequence: stop.sequence,
        }))}
        color={route.color}
        height={320}
        ariaLabel={routeName}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{tc("edit")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={saveRouteAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={route.id} />
              <Field label={t("routeCode")} htmlFor="code">
                <Input id="code" name="code" defaultValue={route.code} required maxLength={24} />
              </Field>
              <Field label={t("routeName")} htmlFor="name">
                <Input id="name" name="name" defaultValue={route.name} required maxLength={120} />
              </Field>
              <Field label={t("routeNameBn")} htmlFor="name_bn">
                <Input id="name_bn" name="name_bn" defaultValue={route.name_bn ?? ""} maxLength={120} />
              </Field>
              <Field label={t("destinationOffice")} htmlFor="destination_office_id">
                <Select id="destination_office_id" name="destination_office_id" defaultValue={route.destination_office_id}>
                  {offices.map((office) => (
                    <option key={office.id} value={office.id}>
                      {office.code} · {locale === "bn" && office.name_bn ? office.name_bn : office.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("direction")} htmlFor="direction">
                <Select id="direction" name="direction" defaultValue={route.direction}>
                  <option value="to_office">{t("directions.to_office")}</option>
                  <option value="from_office">{t("directions.from_office")}</option>
                </Select>
              </Field>
              <Field label={t("color")} htmlFor="color">
                <Input id="color" name="color" type="color" defaultValue={route.color} className="h-12 p-1" />
              </Field>
              <Field label={t("status")} htmlFor="status">
                <Select id="status" name="status" defaultValue={route.status}>
                  <option value="draft">draft</option>
                  <option value="active">active</option>
                  <option value="archived">archived</option>
                </Select>
              </Field>
              <div className="flex items-end">
                <SubmitButton>{tc("save")}</SubmitButton>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <MapPin className="h-4 w-4" aria-hidden />
              {editingStop ? `${tc("edit")}: ${editingStop.name}` : t("addStop")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form action={saveStopAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="route_id" value={route.id} />
              {editingStop ? <input type="hidden" name="id" value={editingStop.id} /> : null}
              <Field label={t("stopName")} htmlFor="stop_name" className="sm:col-span-2">
                <Input id="stop_name" name="name" defaultValue={editingStop?.name ?? ""} required maxLength={120} />
              </Field>
              <Field label={t("stopNameBn")} htmlFor="stop_name_bn">
                <Input id="stop_name_bn" name="name_bn" defaultValue={editingStop?.name_bn ?? ""} maxLength={120} />
              </Field>
              <Field label={t("sequence")} htmlFor="sequence">
                <Input id="sequence" name="sequence" type="number" min={1} max={200} defaultValue={editingStop?.sequence ?? nextSequence} required />
              </Field>
              <Field label={t("latitude")} htmlFor="stop_latitude">
                <Input id="stop_latitude" name="latitude" type="number" step="0.000001" min={-90} max={90} defaultValue={editingStop?.latitude ?? ""} required />
              </Field>
              <Field label={t("longitude")} htmlFor="stop_longitude">
                <Input id="stop_longitude" name="longitude" type="number" step="0.000001" min={-180} max={180} defaultValue={editingStop?.longitude ?? ""} required />
              </Field>
              <Field label={t("offsetMin")} htmlFor="offset_min">
                <Input id="offset_min" name="offset_min" type="number" min={0} max={1440} defaultValue={editingStop?.offset_min ?? 0} />
              </Field>
              <Field label={t("dwellSeconds")} htmlFor="dwell_s">
                <Input id="dwell_s" name="dwell_s" type="number" min={0} max={3600} defaultValue={editingStop?.dwell_s ?? 30} />
              </Field>
              <div className="flex items-center gap-2 sm:col-span-2">
                <SubmitButton variant={editingStop ? "default" : "outline"}>
                  {editingStop ? tc("save") : t("addStop")}
                </SubmitButton>
                {editingStop ? (
                  <Link href={`/admin/routes/${route.id}`} className="text-xs font-semibold text-primary underline">
                    {tc("cancel")}
                  </Link>
                ) : null}
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {stops.length === 0 ? (
        <EmptyState title={t("stopsTitle")} description={t("routesSubtitle")} />
      ) : (
        <TableWrap>
          <Table>
            <thead>
              <tr>
                <Th>{t("sequence")}</Th>
                <Th>{t("stopName")}</Th>
                <Th>{t("offsetMin")}</Th>
                <Th>{t("distance")}</Th>
                <Th>{tc("actions")}</Th>
              </tr>
            </thead>
            <tbody>
              {stops.map((stop) => {
                return (
                  <tr key={stop.id}>
                    <Td className="font-bold">{stop.sequence}</Td>
                    <Td>
                      <span className="block font-medium">
                        {locale === "bn" && stop.name_bn ? stop.name_bn : stop.name}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {stop.latitude.toFixed(5)}, {stop.longitude.toFixed(5)}
                      </span>
                    </Td>
                    <Td>{stop.offset_min} {tc("min")}</Td>
                    <Td>{formatDistance(stop.leg_distance_m)}</Td>
                    <Td>
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/admin/routes/${route.id}?edit=${stop.id}`}
                          className="text-xs font-semibold text-primary underline"
                        >
                          {tc("edit")}
                        </Link>
                        <form action={deleteStopAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="id" value={stop.id} />
                          <input type="hidden" name="route_id" value={route.id} />
                          <ConfirmSubmit size="sm" variant="ghost" message={tc("delete") + "?"}>
                            {tc("delete")}
                          </ConfirmSubmit>
                        </form>
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </div>
  );
}
