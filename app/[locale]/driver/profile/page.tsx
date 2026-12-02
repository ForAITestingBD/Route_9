import { KeyRound, ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireSession } from "@/lib/auth/session";
import { ProfileForm } from "@/components/profile/profile-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/table";
import { buttonVariants } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function DriverProfilePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await requireSession(locale);
  const t = await getTranslations({ locale, namespace: "employee" });
  const ta = await getTranslations({ locale, namespace: "auth" });
  const td = await getTranslations({ locale, namespace: "driver" });
  const tc = await getTranslations({ locale, namespace: "common" });

  return (
    <div className="space-y-4">
      <PageHeader title={t("profileTitle")} description={t("profileSubtitle")} />

      <Card>
        <CardHeader>
          <CardTitle>{session.profile.full_name}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {session.profile.employee_code} · {td("dashboardTitle")}
          </p>
        </CardHeader>
        <CardContent>
          <ProfileForm profile={session.profile} locale={locale} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <KeyRound className="h-4 w-4" aria-hidden />
            {t("passwordSection")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Link href="/change-password" className={buttonVariants({ variant: "outline", size: "sm" })}>
            {ta("changePasswordTitle")}
          </Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4" aria-hidden />
            {t("privacyTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-relaxed text-muted-foreground">{t("privacyBody")}</p>
          <p className="mt-2 text-xs text-muted-foreground">{tc("notSet")}: {session.profile.consent_at ?? "—"}</p>
        </CardContent>
      </Card>
    </div>
  );
}
