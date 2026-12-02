import { ShieldCheck, KeyRound } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireSession } from "@/lib/auth/session";
import { ProfileForm } from "@/components/profile/profile-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/table";
import { buttonVariants } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await requireSession(locale);
  const t = await getTranslations({ locale, namespace: "employee" });
  const ta = await getTranslations({ locale, namespace: "auth" });
  const tc = await getTranslations({ locale, namespace: "common" });

  const profile = session.profile;

  return (
    <div className="space-y-4">
      <PageHeader title={t("profileTitle")} description={t("profileSubtitle")} />

      <Card>
        <CardHeader>
          <CardTitle>{profile.full_name}</CardTitle>
          <CardDescription>
            {profile.employee_code} · {profile.department ?? tc("notSet")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm profile={profile} locale={locale} />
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
          <Link
            href="/change-password"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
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
        </CardContent>
      </Card>
    </div>
  );
}
