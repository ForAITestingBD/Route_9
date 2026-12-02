"use client";

import {
  Armchair,
  BarChart3,
  Building2,
  Bus,
  CalendarClock,
  LayoutDashboard,
  Map,
  MapPinned,
  Route as RouteIcon,
  ScrollText,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const items: Array<{ href: string; key: string; icon: LucideIcon }> = [
  { href: "/admin", key: "dashboard", icon: LayoutDashboard },
  { href: "/admin/tracking", key: "tracking", icon: Map },
  { href: "/admin/trips", key: "trips", icon: MapPinned },
  { href: "/admin/schedules", key: "schedules", icon: CalendarClock },
  { href: "/admin/allocations", key: "allocations", icon: Armchair },
  { href: "/admin/routes", key: "routes", icon: RouteIcon },
  { href: "/admin/vehicles", key: "vehicles", icon: Bus },
  { href: "/admin/employees", key: "employees", icon: Users },
  { href: "/admin/offices", key: "offices", icon: Building2 },
  { href: "/admin/reports", key: "reports", icon: BarChart3 },
  { href: "/admin/audit", key: "audit", icon: ScrollText },
  { href: "/admin/settings", key: "settings", icon: Settings },
];

export function AdminNav({ mobile = false }: { mobile?: boolean }) {
  const t = useTranslations("nav");
  const pathname = usePathname();

  return (
    <nav
      aria-label={t("admin")}
      className={cn(
        mobile ? "flex gap-1 overflow-x-auto px-2 py-2" : "flex flex-col gap-0.5 px-2",
      )}
    >
      {items.map((item) => {
        const active =
          item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
              mobile ? "whitespace-nowrap" : "",
              active
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            <span>{t(item.key)}</span>
          </Link>
        );
      })}
    </nav>
  );
}
