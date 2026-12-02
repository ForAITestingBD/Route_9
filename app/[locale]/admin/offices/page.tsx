import { Building2, MapPin, Pencil, Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { saveOfficeAction, toggleOfficeAction } from "@/lib/actions/admin/master";
import { AdminFeedback } from "@/components/admin/feedback";
import { SubmitButton } from "@/components/admin/submit-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { EmptyState, PageHeader, Table, TableWrap, Td, Th } from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function AdminOfficesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ edit?: string; saved?: string; error?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const session = await requireRole(locale, ["super_admin", "transport_admin"]);
  const t = await getTranslations({ locale, namespace: "admin" });
  const tc = await getTranslations({ locale, namespace: "common" });

  const { data: offices } = await session.supabase.from("offices").select("*").order("name");
  const rows = offices ?? [];
  const editing = query.edit ? rows.find((office) => office.id === query.edit) : null;

  return (
    <div className="space-y-4">
      <PageHeader title={t("offices")} description={t("officesSubtitle")} />
      <AdminFeedback locale={locale} saved={query.saved} error={query.error} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <Plus className="h-4 w-4" aria-hidden />
            {editing ? `${tc("edit")}: ${editing.name}` : t("newOffice")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form action={saveOfficeAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <input type="hidden" name="locale" value={locale} />
            {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
            <Field label={t("officeCode")} htmlFor="code">
              <Input id="code" name="code" defaultValue={editing?.code ?? ""} required maxLength={16} placeholder="HEAD" />
            </Field>
            <Field label={t("officeName")} htmlFor="name">
              <Input id="name" name="name" defaultValue={editing?.name ?? ""} required maxLength={120} />
            </Field>
            <Field label={t("officeNameBn")} htmlFor="name_bn">
              <Input id="name_bn" name="name_bn" defaultValue={editing?.name_bn ?? ""} maxLength={120} />
            </Field>
            <Field label={t("officeType")} htmlFor="type">
              <Select id="type" name="type" defaultValue={editing?.type ?? "branch"}>
                <option value="head_office">{t("officeTypes.head_office")}</option>
                <option value="branch">{t("officeTypes.branch")}</option>
                <option value="factory">{t("officeTypes.factory")}</option>
                <option value="depot">{t("officeTypes.depot")}</option>
                <option value="other">{t("officeTypes.other")}</option>
              </Select>
            </Field>
            <Field label={t("latitude")} htmlFor="latitude">
              <Input id="latitude" name="latitude" type="number" step="0.000001" min={-90} max={90} defaultValue={editing?.latitude ?? ""} />
            </Field>
            <Field label={t("longitude")} htmlFor="longitude">
              <Input id="longitude" name="longitude" type="number" step="0.000001" min={-180} max={180} defaultValue={editing?.longitude ?? ""} />
            </Field>
            <Field label={t("geofence")} htmlFor="geofence_radius_m">
              <Input id="geofence_radius_m" name="geofence_radius_m" type="number" min={25} max={5000} defaultValue={editing?.geofence_radius_m ?? 300} />
            </Field>
            <Field label={t("address")} htmlFor="address" className="sm:col-span-2 lg:col-span-3">
              <Textarea id="address" name="address" defaultValue={editing?.address ?? ""} rows={2} maxLength={300} />
            </Field>
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" name="is_active" defaultChecked={editing?.is_active ?? true} className="h-4 w-4" />
              {tc("active")}
            </label>
            <div className="flex items-center gap-2 sm:col-span-2">
              <SubmitButton>
                <Building2 className="h-4 w-4" aria-hidden />
                {editing ? tc("save") : tc("create")}
              </SubmitButton>
              {editing ? (
                <Link href="/admin/offices" className="text-xs font-semibold text-primary underline">
                  {tc("cancel")}
                </Link>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {rows.length === 0 ? (
        <EmptyState title={t("noOffices")} description={t("officesSubtitle")} />
      ) : (
        <TableWrap>
          <Table>
            <thead>
              <tr>
                <Th>{t("officeCode")}</Th>
                <Th>{t("officeName")}</Th>
                <Th>{t("officeType")}</Th>
                <Th>{t("latitude")} / {t("longitude")}</Th>
                <Th>{t("geofence")}</Th>
                <Th>{tc("status")}</Th>
                <Th>{tc("actions")}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((office) => (
                <tr key={office.id}>
                  <Td className="font-mono text-xs">{office.code}</Td>
                  <Td>
                    <span className="block font-medium">
                      {locale === "bn" && office.name_bn ? office.name_bn : office.name}
                    </span>
                    <span className="text-xs text-muted-foreground">{office.address ?? "—"}</span>
                  </Td>
                  <Td>{t(`officeTypes.${office.type}`)}</Td>
                  <Td className="text-xs">
                    {office.latitude !== null && office.longitude !== null ? (
                      <>
                        {office.latitude.toFixed(5)}, {office.longitude.toFixed(5)}
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-warning">
                        <MapPin className="h-3 w-3" aria-hidden />
                        TODO(APL)
                      </span>
                    )}
                  </Td>
                  <Td>{office.geofence_radius_m} m</Td>
                  <Td>
                    <Badge variant={office.is_active ? "success" : "muted"}>
                      {office.is_active ? tc("active") : tc("inactive")}
                    </Badge>
                  </Td>
                  <Td>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/admin/offices?edit=${office.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline"
                      >
                        <Pencil className="h-3 w-3" aria-hidden />
                        {tc("edit")}
                      </Link>
                      <form action={toggleOfficeAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="id" value={office.id} />
                        <input type="hidden" name="is_active" value={office.is_active ? "false" : "true"} />
                        <Button type="submit" size="sm" variant="ghost">
                          {office.is_active ? tc("inactive") : tc("active")}
                        </Button>
                      </form>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </div>
  );
}
