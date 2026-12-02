import { AdminShell } from "@/components/layout/admin-shell";
import { requireRole } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await requireRole(locale, ["super_admin", "transport_admin"]);

  return (
    <AdminShell profile={session.profile} locale={locale}>
      {children}
    </AdminShell>
  );
}
