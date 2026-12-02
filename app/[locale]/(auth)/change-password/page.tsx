import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getSessionProfile, localePath } from "@/lib/auth/session";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";

export const dynamic = "force-dynamic";

export default async function ChangePasswordPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await getSessionProfile();
  const t = await getTranslations({ locale, namespace: "auth" });

  if (!session.configured) redirect(localePath(locale, "/login?error=config"));
  if (!session.profile) redirect(localePath(locale, "/login"));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{t("changePasswordTitle")}</CardTitle>
        <CardDescription>{t("changePasswordSubtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {session.profile.must_change_password ? (
          <Alert variant="info" title={t("changeRequiredNotice")} />
        ) : null}
        <ChangePasswordForm locale={locale} />
      </CardContent>
    </Card>
  );
}
