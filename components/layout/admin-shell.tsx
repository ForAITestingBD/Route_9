import { getTranslations } from "next-intl/server";
import { BrandMark } from "@/components/brand-mark";
import { AdminNav } from "@/components/layout/admin-nav";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { SignOutButton } from "@/components/layout/sign-out-button";
import type { ProfileRow } from "@/types/database";
import { isAdminRole } from "@/lib/permissions/roles";

export async function AdminShell({
  profile,
  locale,
  children,
}: {
  profile: ProfileRow;
  locale: string;
  children: React.ReactNode;
}) {
  const t = await getTranslations({ locale, namespace: "nav" });
  const tr = await getTranslations({ locale, namespace: "roles" });

  if (!isAdminRole(profile.role)) return null;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[264px_1fr]">
      <aside className="hidden border-r border-border bg-card lg:flex lg:h-dvh lg:flex-col lg:sticky lg:top-0">
        <div className="border-b border-border p-4">
          <BrandMark compact />
        </div>
        <div className="flex-1 overflow-y-auto py-3">
          <AdminNav />
        </div>
        <div className="space-y-3 border-t border-border p-3">
          <div className="rounded-lg bg-muted px-3 py-2">
            <p className="truncate text-sm font-semibold">{profile.full_name}</p>
            <p className="text-xs text-muted-foreground">
              {tr(profile.role)} · {profile.employee_code}
            </p>
          </div>
          <div className="flex items-center justify-between">
            <LanguageSwitcher compact />
            <SignOutButton />
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between px-3 py-2">
            <BrandMark compact />
            <div className="flex items-center gap-1">
              <LanguageSwitcher compact />
              <SignOutButton compact />
            </div>
          </div>
          <div className="border-t border-border">
            <AdminNav mobile />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
