import { redirect } from "next/navigation";
import { getSessionProfile, localePath } from "@/lib/auth/session";
import { homePathForRole } from "@/lib/permissions/roles";

export const dynamic = "force-dynamic";

export default async function LocaleHomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await getSessionProfile();

  if (!session.profile) {
    redirect(localePath(locale, "/login"));
  }
  if (session.profile.must_change_password) {
    redirect(localePath(locale, "/change-password"));
  }
  redirect(localePath(locale, homePathForRole(session.profile.role)));
}
