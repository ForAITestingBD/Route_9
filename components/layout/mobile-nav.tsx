"use client";

import { History, House, MapPinned, UserRound, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { AppRole } from "@/types/database";

export function MobileNav({ role }: { role: AppRole }) {
  const t = useTranslations("nav");
  const pathname = usePathname();

  const items: Array<{ href: string; key: string; icon: LucideIcon }> =
    role === "driver"
      ? [
          { href: "/driver", key: "dashboard", icon: House },
          { href: "/driver/history", key: "trips", icon: History },
          { href: "/driver/profile", key: "profile", icon: UserRound },
        ]
      : [
          { href: "/employee", key: "myTrips", icon: House },
          { href: "/employee/my-route", key: "myRoute", icon: MapPinned },
          { href: "/employee/profile", key: "profile", icon: UserRound },
        ];

  return (
    <nav
      aria-label={t("menu")}
      className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur"
    >
      <div className="mx-auto grid max-w-lg grid-cols-3">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-medium",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <Icon className="h-5 w-5" aria-hidden />
              <span>{t(item.key)}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
