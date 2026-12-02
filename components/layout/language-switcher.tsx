"use client";

import { useTransition } from "react";
import { useLocale } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { Globe2 } from "lucide-react";
import { routing } from "@/i18n/routing";

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <Globe2 className="h-4 w-4" aria-hidden />
      <span className="sr-only">Language</span>
      <select
        className="min-h-10 rounded-lg border border-border bg-card px-2 py-1 text-xs font-medium text-foreground"
        value={locale}
        disabled={pending}
        onChange={(event) => {
          const next = event.target.value;
          startTransition(() => {
            router.replace(pathname, { locale: next });
          });
        }}
      >
        {routing.locales.map((item) => (
          <option key={item} value={item}>
            {item === "bn" ? (compact ? "বাং" : "বাংলা") : compact ? "EN" : "English"}
          </option>
        ))}
      </select>
    </label>
  );
}
