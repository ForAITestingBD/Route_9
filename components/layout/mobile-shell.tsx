import { BrandMark } from "@/components/brand-mark";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { MobileNav } from "@/components/layout/mobile-nav";
import { SignOutButton } from "@/components/layout/sign-out-button";
import type { ProfileRow } from "@/types/database";
import { privacy } from "@/lib/privacy";

export function MobileShell({
  profile,
  locale,
  children,
}: {
  profile: ProfileRow;
  locale: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-3 py-2">
          <BrandMark compact />
          <div className="flex items-center gap-1">
            <LanguageSwitcher compact />
            <SignOutButton compact />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl px-3 pb-24 pt-4 sm:px-5">{children}</main>
      <p className="mx-auto max-w-3xl px-4 pb-20 text-center text-[11px] text-muted-foreground">
        {privacy.short}
      </p>
      <MobileNav role={profile.role} />
      <span className="sr-only">{locale}</span>
    </div>
  );
}
