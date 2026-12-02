import Link from "next/link";
import { BusFront } from "lucide-react";
import { brand } from "@/lib/brand";
import { cn } from "@/lib/utils";

export function BrandMark({
  href = "/",
  compact = false,
  className,
}: {
  href?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
        {brand.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={brand.logo} alt="" className="h-8 w-8" />
        ) : (
          <BusFront className="h-5 w-5" aria-hidden />
        )}
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-bold tracking-tight">{brand.name}</span>
        {!compact ? (
          <span className="block text-[11px] text-muted-foreground">{brand.tagline}</span>
        ) : null}
      </span>
    </Link>
  );
}
