"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Download, KeyRound, Loader2, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  createEmployeeAction,
  type EmployeeActionResult,
} from "@/lib/actions/admin/employees";
import { downloadText, toCsv } from "@/lib/csv";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";

type Office = { id: string; code: string; name: string; name_bn: string | null };

function Submit() {
  const t = useTranslations("admin");
  const tc = useTranslations("common");
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <UserPlus className="h-4 w-4" aria-hidden />}
      {pending ? tc("creating") : t("addEmployee")}
    </Button>
  );
}

export function NewEmployeeForm({
  locale,
  offices,
  canManageAdmins,
}: {
  locale: string;
  offices: Office[];
  canManageAdmins: boolean;
}) {
  const t = useTranslations("admin");
  const tr = useTranslations("roles");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const ta = useTranslations("auth");
  const [state, formAction] = useActionState<EmployeeActionResult, FormData>(
    createEmployeeAction,
    {},
  );

  const error =
    state.error === "duplicateEmployeeCode"
      ? te("duplicateEmployeeCode")
      : state.error === "noSecretKey"
        ? te("noSecretKey")
        : state.error === "configMissing"
          ? te("configMissing")
          : state.error === "unauthorized"
            ? te("unauthorized")
            : state.error === "invalidInput"
              ? te("invalidInput")
              : state.error
                ? te("generic")
                : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <UserPlus className="h-4 w-4" aria-hidden />
          {t("addEmployee")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? <Alert variant="danger" title={error} /> : null}

        {state.credentials ? (
          <Alert variant="success" title={t("credentialsTitle")}>
            <p className="text-sm">{t("credentialsHint")}</p>
            <div className="mt-2 rounded-lg border border-border bg-card p-3 font-mono text-xs">
              <p>{state.credentials.employeeCode}</p>
              <p>{state.credentials.fullName}</p>
              <p className="font-bold">{state.credentials.password}</p>
            </div>
            <Button
              className="mt-2"
              size="sm"
              variant="outline"
              onClick={() =>
                downloadText(
                  `aristo-route-credentials-${state.credentials?.employeeCode}.csv`,
                  toCsv(
                    ["employee_code", "full_name", "temporary_password"],
                    [[state.credentials!.employeeCode, state.credentials!.fullName, state.credentials!.password]],
                  ),
                )
              }
            >
              <Download className="h-4 w-4" aria-hidden />
              {t("downloadCredentials")}
            </Button>
            <p className="mt-2 inline-flex items-center gap-1 text-xs">
              <KeyRound className="h-3.5 w-3.5" aria-hidden />
              {ta("mustChange")}
            </p>
          </Alert>
        ) : null}

        <form action={formAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input type="hidden" name="locale" value={locale} />
          <Field label={t("employeeCode")} htmlFor="employee_code">
            <Input id="employee_code" name="employee_code" required maxLength={32} placeholder="APL1234" />
          </Field>
          <Field label={t("fullName")} htmlFor="full_name">
            <Input id="full_name" name="full_name" required maxLength={120} />
          </Field>
          <Field label={t("fullNameBn")} htmlFor="full_name_bn">
            <Input id="full_name_bn" name="full_name_bn" maxLength={120} />
          </Field>
          <Field label={tc("phone")} htmlFor="new_phone">
            <Input id="new_phone" name="phone" type="tel" maxLength={24} placeholder="+8801XXXXXXXXX" />
          </Field>
          <Field label={t("department")} htmlFor="department">
            <Input id="department" name="department" maxLength={80} />
          </Field>
          <Field label={t("designation")} htmlFor="designation">
            <Input id="designation" name="designation" maxLength={80} />
          </Field>
          <Field label={t("homeOffice")} htmlFor="home_office_id">
            <Select id="home_office_id" name="home_office_id" defaultValue="">
              <option value="">—</option>
              {offices.map((office) => (
                <option key={office.id} value={office.id}>
                  {office.code} · {office.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("role")} htmlFor="role">
            <Select id="role" name="role" defaultValue="employee" disabled={!canManageAdmins}>
              <option value="employee">{tr("employee")}</option>
              {canManageAdmins ? (
                <>
                  <option value="driver">{tr("driver")}</option>
                  <option value="transport_admin">{tr("transport_admin")}</option>
                  <option value="super_admin">{tr("super_admin")}</option>
                </>
              ) : null}
            </Select>
          </Field>
          <div className="flex items-end">
            <Submit />
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
