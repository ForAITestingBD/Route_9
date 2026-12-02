import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";

export default async function NotFound() {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "errors" });
  const tc = await getTranslations({ locale, namespace: "common" });
  return (
    <main className="mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-4xl font-black text-primary">404</p>
      <h1 className="text-xl font-bold">{t("notFound")}</h1>
      <Link href="/" className="text-sm font-semibold text-primary underline">
        {tc("back")}
      </Link>
    </main>
  );
}
