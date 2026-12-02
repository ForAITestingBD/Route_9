import { getTranslations } from "next-intl/server";
import { BrandMark } from "@/components/brand-mark";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { privacy } from "@/lib/privacy";

export default async function AuthLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "privacy" });

  return (
    <div className="flex min-h-dvh flex-col bg-gradient-to-b from-primary/5 via-background to-background">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4">
        <BrandMark />
        <LanguageSwitcher />
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">{children}</div>
      </main>
      <footer className="mx-auto w-full max-w-md px-4 pb-8 text-center text-xs leading-relaxed text-muted-foreground">
        <p>{t("short")}</p>
        <p className="mt-1 opacity-70">{privacy.consentVersion} · TODO(APL): legal review</p>
      </footer>
    </div>
  );
}
