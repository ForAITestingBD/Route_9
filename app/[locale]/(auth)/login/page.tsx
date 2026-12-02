import { redirect } from "next/navigation";
import { getSessionProfile, localePath } from "@/lib/auth/session";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/auth/demo-accounts";
import { homePathForRole } from "@/lib/permissions/roles";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const session = await getSessionProfile();

  if (session.profile) {
    if (session.profile.must_change_password) {
      redirect(localePath(locale, "/change-password"));
    }
    redirect(localePath(locale, homePathForRole(session.profile.role)));
  }

  const initialError = typeof query.error === "string" ? query.error : undefined;
  // Test-only shortcut. Never rendered in production, and only when the demo seed's login
  // domain is configured (the demo accounts cannot authenticate against another domain).
  const showDemoAccounts =
    process.env.NODE_ENV !== "production" &&
    process.env.EMPLOYEE_LOGIN_EMAIL_DOMAIN === "demo.local";

  return (
    <LoginForm
      locale={locale}
      configured={session.configured}
      initialError={initialError}
      demoAccounts={showDemoAccounts ? DEMO_ACCOUNTS : []}
      demoPassword={showDemoAccounts ? DEMO_PASSWORD : ""}
    />
  );
}
