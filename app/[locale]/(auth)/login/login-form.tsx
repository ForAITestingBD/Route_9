"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { AlertCircle, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { loginAction, type AuthState } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export type DemoAccountOption = { code: string; role: string };

function SubmitButton() {
  const t = useTranslations("auth");
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="w-full" disabled={pending}>
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
      {pending ? t("signingIn") : t("signIn")}
    </Button>
  );
}

export function LoginForm({
  locale,
  configured,
  initialError,
  demoAccounts,
  demoPassword,
}: {
  locale: string;
  configured: boolean;
  initialError?: string;
  demoAccounts: readonly DemoAccountOption[];
  demoPassword: string;
}) {
  const t = useTranslations("auth");
  const te = useTranslations("errors");
  const tr = useTranslations("roles");
  const [state, formAction] = useActionState<AuthState, FormData>(loginAction, {});
  const [employeeCode, setEmployeeCode] = useState("");
  const [password, setPassword] = useState("");
  const [demoCode, setDemoCode] = useState("");

  const selectDemoAccount = (code: string) => {
    setDemoCode(code);
    const account = demoAccounts.find((item) => item.code === code);
    if (account) {
      setEmployeeCode(account.code);
      setPassword(demoPassword);
    }
  };

  const errorKey = state.error ?? initialError;
  const errorMessage =
    errorKey === "config"
      ? t("configMissingBody")
      : errorKey === "inactive"
        ? t("accountInactive")
        : errorKey === "rate"
          ? te("unauthorized")
          : errorKey
            ? t("invalidCredentials")
            : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{t("loginTitle")}</CardTitle>
        <CardDescription>{t("loginSubtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!configured ? (
          <Alert variant="warning" title={t("configMissing")}>
            {t("configMissingBody")}
          </Alert>
        ) : null}

        {errorMessage ? (
          <Alert variant="danger" title={errorMessage}>
            <span className="inline-flex items-center gap-1">
              <AlertCircle className="h-3.5 w-3.5" aria-hidden />
              {t("invalidCredentials")}
            </span>
          </Alert>
        ) : null}

        <form action={formAction} className="space-y-4">
          <input type="hidden" name="locale" value={locale} />
          {demoAccounts.length > 0 ? (
            <Field label={t("demoAccount")} htmlFor="demoAccount" hint={t("demoAccountHint")}>
              <Select
                id="demoAccount"
                value={demoCode}
                onChange={(event) => selectDemoAccount(event.target.value)}
                disabled={!configured}
              >
                <option value="">{t("demoAccountPlaceholder")}</option>
                {demoAccounts.map((account) => (
                  <option key={account.code} value={account.code}>
                    {account.code} · {tr(account.role)}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field label={t("employeeId")} htmlFor="employeeCode">
            <Input
              id="employeeCode"
              name="employeeCode"
              autoComplete="username"
              autoCapitalize="characters"
              spellCheck={false}
              required
              placeholder={t("employeeIdPlaceholder")}
              value={employeeCode}
              onChange={(event) => setEmployeeCode(event.target.value)}
              disabled={!configured}
            />
          </Field>
          <Field label={t("password")} htmlFor="password">
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={!configured}
            />
          </Field>
          <SubmitButton />
        </form>

        <p className="text-center text-xs text-muted-foreground">
          Forgot your password? Ask your transport admin to reset it.
        </p>
        <p className="text-center text-xs text-muted-foreground">{t("privacyNotice")}</p>
      </CardContent>
    </Card>
  );
}
