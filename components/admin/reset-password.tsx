"use client";

import { useState, useTransition } from "react";
import { Download, KeyRound, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { resetEmployeePasswordAction } from "@/lib/actions/admin/employees";
import { downloadText, toCsv } from "@/lib/csv";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function ResetPassword({
  profileId,
  locale,
  employeeCode,
  fullName,
}: {
  profileId: string;
  locale: string;
  employeeCode: string;
  fullName: string;
}) {
  const t = useTranslations("admin");
  const te = useTranslations("errors");
  const [password, setPassword] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const reset = () => {
    if (!window.confirm(t("resetPasswordConfirm"))) return;
    startTransition(async () => {
      const result = await resetEmployeePasswordAction(profileId, locale);
      if (result.error) {
        setError(result.error === "noSecretKey" ? te("noSecretKey") : te("generic"));
        return;
      }
      setError(null);
      setPassword(result.password ?? null);
    });
  };

  return (
    <div className="space-y-2">
      <Button variant="outline" size="sm" onClick={reset} disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <KeyRound className="h-4 w-4" aria-hidden />}
        {t("resetPassword")}
      </Button>
      {error ? <Alert variant="danger" title={error} /> : null}
      {password ? (
        <Alert variant="success" title={t("credentialsTitle")}>
          <p className="font-mono text-xs">{employeeCode}</p>
          <p className="font-mono text-sm font-bold">{password}</p>
          <Button
            className="mt-2"
            size="sm"
            variant="outline"
            onClick={() =>
              downloadText(
                `aristo-route-credentials-${employeeCode}.csv`,
                toCsv(["employee_code", "full_name", "temporary_password"], [[employeeCode, fullName, password]]),
              )
            }
          >
            <Download className="h-4 w-4" aria-hidden />
            {t("downloadCredentials")}
          </Button>
        </Alert>
      ) : null}
    </div>
  );
}
