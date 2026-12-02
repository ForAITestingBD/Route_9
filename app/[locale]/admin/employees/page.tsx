import { Search, Users } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { AdminFeedback } from "@/components/admin/feedback";
import { ImportEmployees } from "@/components/admin/import-employees";
import { NewEmployeeForm } from "@/components/admin/new-employee-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { EmptyState, PageHeader, Table, TableWrap, Td, Th } from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function AdminEmployeesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; role?: string; saved?: string; error?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const session = await requireRole(locale, ["super_admin", "transport_admin"]);
  const t = await getTranslations({ locale, namespace: "admin" });
  const tc = await getTranslations({ locale, namespace: "common" });
  const tr = await getTranslations({ locale, namespace: "roles" });

  const q = (query.q ?? "").trim().slice(0, 80);
  const role = ["employee", "driver", "transport_admin", "super_admin"].includes(query.role ?? "")
    ? query.role!
    : "all";

  let profilesQuery = session.supabase
    .from("profiles")
    .select("*")
    .order("full_name")
    .limit(500);
  if (role !== "all") profilesQuery = profilesQuery.eq("role", role as never);
  if (q) profilesQuery = profilesQuery.or(`full_name.ilike.%${q}%,employee_code.ilike.%${q}%`);

  const [profileResult, officeResult] = await Promise.all([
    profilesQuery,
    session.supabase.from("offices").select("id, code, name, name_bn").eq("is_active", true).order("name"),
  ]);

  const profiles = profileResult.data ?? [];
  const offices = officeResult.data ?? [];
  const officeMap = new Map(offices.map((office) => [office.id, office]));
  const canManageAdmins = session.profile.role === "super_admin";

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("employees")}
        description={t("employeesSubtitle")}
        action={
          <Badge variant={isAdminClientConfigured() ? "success" : "warning"}>
            {isAdminClientConfigured() ? tc("active") : tc("notSet")}
          </Badge>
        }
      />
      <AdminFeedback locale={locale} saved={query.saved} error={query.error} />

      <NewEmployeeForm locale={locale} offices={offices} canManageAdmins={canManageAdmins} />
      <ImportEmployees locale={locale} />

      <form method="get" className="flex flex-wrap items-end gap-2">
        <Field label={tc("search")} htmlFor="q" className="min-w-56 flex-1">
          <Input id="q" name="q" defaultValue={q} placeholder="APL1234 / name" />
        </Field>
        <Field label={t("role")} htmlFor="role" className="w-48">
          <Select id="role" name="role" defaultValue={role}>
            <option value="all">{tc("all")}</option>
            <option value="employee">{tr("employee")}</option>
            <option value="driver">{tr("driver")}</option>
            <option value="transport_admin">{tr("transport_admin")}</option>
            <option value="super_admin">{tr("super_admin")}</option>
          </Select>
        </Field>
        <Button type="submit" variant="outline">
          <Search className="h-4 w-4" aria-hidden />
          {tc("search")}
        </Button>
      </form>

      {profiles.length === 0 ? (
        <EmptyState title={t("noEmployees")} description={t("employeesSubtitle")} />
      ) : (
        <TableWrap>
          <Table>
            <thead>
              <tr>
                <Th>{t("employeeCode")}</Th>
                <Th>{t("fullName")}</Th>
                <Th>{t("department")}</Th>
                <Th>{t("homeOffice")}</Th>
                <Th>{t("role")}</Th>
                <Th>{tc("status")}</Th>
                <Th>{tc("actions")}</Th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((profile) => {
                const office = profile.home_office_id ? officeMap.get(profile.home_office_id) : null;
                return (
                  <tr key={profile.id}>
                    <Td className="font-mono text-xs">{profile.employee_code}</Td>
                    <Td>
                      <span className="block font-medium">{profile.full_name}</span>
                      {profile.phone ? <span className="text-xs text-muted-foreground">{profile.phone}</span> : null}
                    </Td>
                    <Td className="text-xs">
                      {profile.department ?? "—"}
                      {profile.designation ? <span className="block text-muted-foreground">{profile.designation}</span> : null}
                    </Td>
                    <Td className="text-xs">{office?.code ?? "—"}</Td>
                    <Td>
                      <Badge variant={profile.role === "super_admin" ? "danger" : profile.role === "transport_admin" ? "warning" : "outline"}>
                        {tr(profile.role)}
                      </Badge>
                    </Td>
                    <Td>
                      <Badge variant={profile.is_active ? "success" : "muted"}>
                        {profile.is_active ? tc("active") : tc("inactive")}
                      </Badge>
                      {profile.must_change_password ? (
                        <Badge variant="warning" className="mt-1 block w-fit">
                          {tc("required")}
                        </Badge>
                      ) : null}
                    </Td>
                    <Td>
                      <Link href={`/admin/employees/${profile.id}`} className="text-xs font-semibold text-primary underline">
                        {tc("viewDetails")}
                      </Link>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </TableWrap>
      )}

      <p className="flex items-center gap-1 text-xs text-muted-foreground">
        <Users className="h-3.5 w-3.5" aria-hidden />
        {profiles.length} {tc("employees")}
      </p>
    </div>
  );
}
