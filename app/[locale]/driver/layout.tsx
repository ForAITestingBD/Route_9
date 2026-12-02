import { MobileShell } from "@/components/layout/mobile-shell";
import { requireRole } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function DriverLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await requireRole(locale, ["driver"]);

  return (
    <MobileShell profile={session.profile} locale={locale}>
      {children}
    </MobileShell>
  );
}
