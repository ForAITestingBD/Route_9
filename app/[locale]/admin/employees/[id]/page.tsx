import { notFound } from "next/navigation";
import { ArrowLeft, Building2, IdCard, ShieldCheck, UserCog } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import {
  setEmployeeActiveAction,
  setEmployeeRoleAction,
  updateEmployeeAction,
} from "@/lib/actions/admin/employees";
import { setAdminScopesAction } from "@/lib/actions/admin/allocations";
import { saveDriverDetailsAction } from "@/lib/actions/admin/settings";
import { AdminFeedback } from "@/components/admin/feedback";
import { ConfirmSubmit, SubmitButton } from "@/components/admin/submit-button";
import { ResetPassword } from "@/components/admin/reset-password";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function AdminEmployeeDetailPage({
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
  const tr = await getTranslations({ locale, namespace: "roles" });
  const ts = await getTranslations({ locale, namespace: "status" });

  const { data: profile } = await session.supabase.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!profile) notFound();

  const [officeResult, driverResult, scopeResult] = await Promise.all([
    session.supabase.from("offices").select("id, code, name, name_bn").eq("is_active", true).order("name"),
    session.supabase.from("drivers").select("*").eq("profile_id", id).maybeSingle(),
    session.supabase.from("admin_office_scopes").select("office_id").eq("profile_id", id),
  ]);

  const offices = officeResult.data ?? [];
  const driver = driverResult.data;
  const scopes = new Set((scopeResult.data ?? []).map((row) => row.office_id));
  const canManageAdmins = session.profile.role === "super_admin";
  const isSelf = profile.id === session.userId;
  const isAdminAccount = profile.role === "super_admin" || profile.role === "transport_admin";
  const canEdit = canManageAdmins || !isAdminAccount;

  return (
    <div className="space-y-4">
      <Link href="/admin/employees" className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        {tc("back")}
      </Link>

      <PageHeader
        title={profile.full_name}
        description={`${profile.employee_code} · ${tr(profile.role)} · ${profile.is_active ? tc("active") : tc("inactive")}`}
        action={
          <Badge variant={profile.is_active ? "success" : "muted"}>
            {profile.is_active ? tc("active") : tc("inactive")}
          </Badge>
        }
      />

      <AdminFeedback locale={locale} saved={query.saved} error={query.error} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-[11px] uppercase text-muted-foreground">{t("department")}</p>
          <p className="font-medium">{profile.department ?? "—"}</p>
          <p className="text-xs text-muted-foreground">{profile.designation ?? "—"}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-[11px] uppercase text-muted-foreground">{t("homeOffice")}</p>
          <p className="font-medium">
            {offices.find((office) => office.id === profile.home_office_id)?.code ?? "—"}
          </p>
          <p className="text-xs text-muted-foreground">{tc("phone")}: {profile.phone ?? "—"}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-[11px] uppercase text-muted-foreground">{tc("language")}</p>
          <p className="font-medium">{profile.preferred_language === "bn" ? tc("bangla") : tc("english")}</p>
          <p className="text-xs text-muted-foreground">{profile.must_change_password ? tc("required") : ts("active")}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-[11px] uppercase text-muted-foreground">{tc("status")}</p>
          <p className="font-medium">{formatDate(profile.created_at, locale)}</p>
          <p className="text-xs text-muted-foreground">{profile.last_login_at ? formatDate(profile.last_login_at, locale) : "—"}</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <IdCard className="h-4 w-4" aria-hidden />
              {tc("edit")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form action={updateEmployeeAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="profile_id" value={profile.id} />
              <Field label={t("fullName")} htmlFor="full_name">
                <Input id="full_name" name="full_name" defaultValue={profile.full_name} required disabled={!canEdit} />
              </Field>
              <Field label={t("fullNameBn")} htmlFor="full_name_bn">
                <Input id="full_name_bn" name="full_name_bn" defaultValue={profile.full_name_bn ?? ""} disabled={!canEdit} />
              </Field>
              <Field label={tc("phone")} htmlFor="phone">
                <Input id="phone" name="phone" type="tel" defaultValue={profile.phone ?? ""} disabled={!canEdit} />
              </Field>
              <Field label={t("department")} htmlFor="department">
                <Input id="department" name="department" defaultValue={profile.department ?? ""} disabled={!canEdit} />
              </Field>
              <Field label={t("designation")} htmlFor="designation">
                <Input id="designation" name="designation" defaultValue={profile.designation ?? ""} disabled={!canEdit} />
              </Field>
              <Field label={t("homeOffice")} htmlFor="home_office_id">
                <Select id="home_office_id" name="home_office_id" defaultValue={profile.home_office_id ?? ""} disabled={!canEdit}>
                  <option value="">—</option>
                  {offices.map((office) => (
                    <option key={office.id} value={office.id}>
                      {office.code} · {office.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="sm:col-span-2">
                <SubmitButton disabled={!canEdit}>{tc("save")}</SubmitButton>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4" aria-hidden />
              {t("role")} & {tc("status")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {canManageAdmins ? (
              <form action={setEmployeeRoleAction} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="profile_id" value={profile.id} />
                <Field label={t("role")} htmlFor="role" className="min-w-44 flex-1">
                  <Select id="role" name="role" defaultValue={profile.role} disabled={isSelf}>
                    <option value="employee">{tr("employee")}</option>
                    <option value="driver">{tr("driver")}</option>
                    <option value="transport_admin">{tr("transport_admin")}</option>
                    <option value="super_admin">{tr("super_admin")}</option>
                  </Select>
                </Field>
                <SubmitButton variant="outline" disabled={isSelf}>
                  {tc("save")}
                </SubmitButton>
              </form>
            ) : (
              <p className="text-sm text-muted-foreground">{tr(profile.role)}</p>
            )}

            <form action={setEmployeeActiveAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="profile_id" value={profile.id} />
              <input type="hidden" name="is_active" value={profile.is_active ? "false" : "true"} />
              <ConfirmSubmit
                variant={profile.is_active ? "danger" : "default"}
                size="sm"
                disabled={isSelf}
                message={`${profile.is_active ? t("deactivate") : t("activate")}?`}
              >
                {profile.is_active ? t("deactivate") : t("activate")}
              </ConfirmSubmit>
            </form>

            <ResetPassword
              profileId={profile.id}
              locale={locale}
              employeeCode={profile.employee_code}
              fullName={profile.full_name}
            />
          </CardContent>
        </Card>
      </div>

      {profile.role === "transport_admin" ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <Building2 className="h-4 w-4" aria-hidden />
              {t("offices")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form action={setAdminScopesAction} className="space-y-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="profile_id" value={profile.id} />
              <div className="grid gap-2 sm:grid-cols-2">
                {offices.map((office) => (
                  <label key={office.id} className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm">
                    <input
                      type="checkbox"
                      name="office_ids"
                      value={office.id}
                      defaultChecked={scopes.has(office.id)}
                      className="h-4 w-4"
                    />
                    <span>
                      <span className="font-medium">{office.code}</span> · {office.name}
                    </span>
                  </label>
                ))}
              </div>
              <SubmitButton disabled={!canManageAdmins}>{tc("save")}</SubmitButton>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {profile.role === "driver" || driver ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <UserCog className="h-4 w-4" aria-hidden />
              {t("driverLicense")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form action={saveDriverDetailsAction} className="grid gap-3 sm:grid-cols-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="profile_id" value={profile.id} />
              <Field label={t("driverLicense")} htmlFor="license_number">
                <Input id="license_number" name="license_number" defaultValue={driver?.license_number ?? ""} />
              </Field>
              <Field label={t("licenseExpiry")} htmlFor="license_expiry">
                <Input id="license_expiry" name="license_expiry" type="date" defaultValue={driver?.license_expiry ?? ""} />
              </Field>
              <Field label={t("emergencyContact")} htmlFor="emergency_contact">
                <Input id="emergency_contact" name="emergency_contact" defaultValue={driver?.emergency_contact ?? ""} />
              </Field>
              <div className="sm:col-span-3">
                <SubmitButton>{tc("save")}</SubmitButton>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {isSelf ? (
        <p className="text-xs text-muted-foreground">{tc("confirm")}: {tc("notSet")}</p>
      ) : null}
    </div>
  );
}
