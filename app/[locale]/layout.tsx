import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { brand } from "@/lib/brand";
import { appConfig } from "@/lib/config";
import { Providers } from "@/components/providers";
import { PwaRegister } from "@/components/pwa-register";
import "../globals.css";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isBn = locale === "bn";

  return {
    metadataBase: new URL(appConfig.appUrl),
    title: {
      default: `${brand.name} — ${isBn ? brand.taglineBn : brand.tagline}`,
      template: `%s · ${brand.name}`,
    },
    description: isBn
      ? "অ্যারিস্টোফার্মা লিমিটেডের কর্মীদের জন্য বাস রুট, সিট ও লাইভ ট্র্যাকিং।"
      : "Employee bus routes, seats and live vehicle tracking for Aristopharma Ltd.",
    applicationName: brand.name,
    manifest: "/manifest.webmanifest",
    icons: {
      icon: [
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
    appleWebApp: {
      capable: true,
      title: brand.shortName,
      statusBarStyle: "default",
    },
    formatDetection: { telephone: false },
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0f766e" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1220" },
  ],
};

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  setRequestLocale(locale);
  const messages = await getMessages();

  return (
    <html lang={locale}>
      <body className="antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
        >
          Skip to content
        </a>
        <NextIntlClientProvider messages={messages} locale={locale} timeZone={appConfig.timezone}>
          <Providers>
            <div id="main-content">{children}</div>
          </Providers>
        </NextIntlClientProvider>
        <PwaRegister />
      </body>
    </html>
  );
}
