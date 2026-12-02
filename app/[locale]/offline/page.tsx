import Link from "next/link";
import { WifiOff } from "lucide-react";
import { getTranslations } from "next-intl/server";

export const dynamic = "force-static";

export default async function OfflinePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "offline" });
  const tb = await getTranslations({ locale, namespace: "brand" });
  const tc = await getTranslations({ locale, namespace: "common" });

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-2xl bg-muted text-muted-foreground">
        <WifiOff className="h-8 w-8" aria-hidden />
      </span>
      <div>
        <h1 className="text-xl font-bold">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("body")}</p>
      </div>
      <Link
        href={`/${locale}`}
        className="inline-flex min-h-12 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground"
      >
        {t("retry")}
      </Link>
      <p className="text-xs text-muted-foreground">
        {tb("appName")} · {tc("loading")}
      </p>
    </main>
  );
}
