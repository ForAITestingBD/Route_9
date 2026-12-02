import { Armchair, Bus, Pencil, Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { saveVehicleAction, toggleVehicleAction } from "@/lib/actions/admin/master";
import { AdminFeedback } from "@/components/admin/feedback";
import { SubmitButton } from "@/components/admin/submit-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { EmptyState, PageHeader, Table, TableWrap, Td, Th } from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function AdminVehiclesPage({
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

  const { data: vehicles } = await session.supabase.from("vehicles").select("*").order("label");
  const rows = vehicles ?? [];
  const editing = query.edit ? rows.find((vehicle) => vehicle.id === query.edit) : null;

  return (
    <div className="space-y-4">
      <PageHeader title={t("vehicles")} description={t("vehiclesSubtitle")} />
      <AdminFeedback locale={locale} saved={query.saved} error={query.error} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <Plus className="h-4 w-4" aria-hidden />
            {editing ? `${tc("edit")}: ${editing.label}` : t("newVehicle")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form action={saveVehicleAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <input type="hidden" name="locale" value={locale} />
            {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
            <Field label={t("registration")} htmlFor="registration_number">
              <Input
                id="registration_number"
                name="registration_number"
                defaultValue={editing?.registration_number ?? ""}
                required
                maxLength={32}
              />
            </Field>
            <Field label={t("label")} htmlFor="label">
              <Input
                id="label"
                name="label"
                defaultValue={editing?.label ?? ""}
                required
                maxLength={80}
              />
            </Field>
            <Field label={t("vehicleType")} htmlFor="type">
              <Select id="type" name="type" defaultValue={editing?.type ?? "bus"}>
                <option value="bus">{t("vehicleTypes.bus")}</option>
                <option value="microbus">{t("vehicleTypes.microbus")}</option>
                <option value="car">{t("vehicleTypes.car")}</option>
              </Select>
            </Field>
            <Field label={tc("capacity")} htmlFor="capacity">
              <Input
                id="capacity"
                name="capacity"
                type="number"
                min={1}
                max={120}
                defaultValue={editing?.capacity ?? 40}
                required
              />
            </Field>
            <Field label={t("blockedSeats")} htmlFor="blocked_seats" hint={t("blockedSeatsHint")}>
              <Input
                id="blocked_seats"
                name="blocked_seats"
                defaultValue={editing?.blocked_seats.join(", ") ?? ""}
                placeholder="1, 2"
              />
            </Field>
            <label className="inline-flex items-center gap-2 self-end text-sm">
              <input
                type="checkbox"
                name="is_active"
                defaultChecked={editing?.is_active ?? true}
                className="h-4 w-4"
              />
              {tc("active")}
            </label>
            <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-3">
              <SubmitButton>
                {editing ? (
                  <Bus className="h-4 w-4" aria-hidden />
                ) : (
                  <Plus className="h-4 w-4" aria-hidden />
                )}
                {editing ? tc("save") : tc("create")}
              </SubmitButton>
              {editing ? (
                <Link
                  href="/admin/vehicles"
                  className="text-xs font-semibold text-primary underline"
                >
                  {tc("cancel")}
                </Link>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {rows.length === 0 ? (
        <EmptyState title={t("noVehicles")} description={t("vehiclesSubtitle")} />
      ) : (
        <TableWrap>
          <Table>
            <thead>
              <tr>
                <Th>{t("label")}</Th>
                <Th>{t("registration")}</Th>
                <Th>{t("vehicleType")}</Th>
                <Th>{tc("capacity")}</Th>
                <Th>{t("blockedSeats")}</Th>
                <Th>{tc("status")}</Th>
                <Th>{tc("actions")}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((vehicle) => (
                <tr key={vehicle.id}>
                  <Td className="font-medium">{vehicle.label}</Td>
                  <Td>{vehicle.registration_number}</Td>
                  <Td>{t(`vehicleTypes.${vehicle.type}`)}</Td>
                  <Td>{vehicle.capacity}</Td>
                  <Td className="text-xs">
                    {vehicle.blocked_seats.length ? vehicle.blocked_seats.join(", ") : "—"}
                  </Td>
                  <Td>
                    <Badge variant={vehicle.is_active ? "success" : "muted"}>
                      {vehicle.is_active ? tc("active") : tc("inactive")}
                    </Badge>
                  </Td>
                  <Td>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/admin/vehicles?edit=${vehicle.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline"
                      >
                        <Pencil className="h-3 w-3" aria-hidden />
                        {tc("edit")}
                      </Link>
                      <Link
                        href={`/admin/vehicles/${vehicle.id}/seats`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline"
                      >
                        <Armchair className="h-3 w-3" aria-hidden />
                        {t("seatPlan")}
                      </Link>
                      <form action={toggleVehicleAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="id" value={vehicle.id} />
                        <input
                          type="hidden"
                          name="is_active"
                          value={vehicle.is_active ? "false" : "true"}
                        />
                        <Button type="submit" size="sm" variant="ghost">
                          {vehicle.is_active ? tc("inactive") : tc("active")}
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
