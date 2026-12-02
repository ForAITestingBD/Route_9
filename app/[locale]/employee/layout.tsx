import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { MobileShell } from "@/components/layout/mobile-shell";
import { requireSession, localePath } from "@/lib/auth/session";
import { isAdminRole } from "@/lib/permissions/roles";

export const dynamic = "force-dynamic";

export default async function EmployeeLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await requireSession(locale);

  if (session.profile.must_change_password) {
    redirect(localePath(locale, "/change-password"));
  }
  if (isAdminRole(session.profile.role)) {
    redirect(localePath(locale, "/admin"));
  }
  if (session.profile.role === "driver") {
    redirect(localePath(locale, "/driver"));
  }

  const t = await getTranslations({ locale, namespace: "nav" });
  return (
    <MobileShell profile={session.profile} locale={locale}>
      <span className="sr-only">{t("myTrips")}</span>
      {children}
    </MobileShell>
  );
}
