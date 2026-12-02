import { Gauge, Settings as SettingsIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { defaultSettings, estimateMonthlyMessages } from "@/lib/config";
import { weekdayLabels } from "@/lib/format";
import { saveSettingsAction } from "@/lib/actions/admin/settings";
import { AdminFeedback } from "@/components/admin/feedback";
import { SubmitButton } from "@/components/admin/submit-button";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field, Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/table";
import type { Json } from "@/types/database";

export const dynamic = "force-dynamic";

function numberSetting(values: Map<string, Json>, key: string, fallback: number): number {
  const value = values.get(key);
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function booleanSetting(values: Map<string, Json>, key: string, fallback: boolean): boolean {
  const value = values.get(key);
  return typeof value === "boolean" ? value : value === "true" ? true : fallback;
}

function daysSetting(values: Map<string, Json>, key: string, fallback: number[]): number[] {
  const value = values.get(key);
  if (Array.isArray(value)) {
    const days = value.map(Number).filter((day) => Number.isInteger(day) && day >= 1 && day <= 7);
    if (days.length > 0) return days;
  }
  return fallback;
}

export default async function AdminSettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const session = await requireRole(locale, ["super_admin", "transport_admin"]);
  const t = await getTranslations({ locale, namespace: "admin" });
  const tc = await getTranslations({ locale, namespace: "common" });
  const weekdays = weekdayLabels(locale);

  const { data: rows } = await session.supabase.from("app_settings").select("key, value");
  const values = new Map<string, Json>((rows ?? []).map((row) => [row.key, row.value]));
  const workingDays = daysSetting(values, "working_days", defaultSettings.workingDays);
  const isSuper = session.profile.role === "super_admin";

  const movingInterval = numberSetting(values, "moving_interval_ms", defaultSettings.movingIntervalMs);
  const estimated = estimateMonthlyMessages({
    tripsPerDay: 40,
    tripMinutes: 75,
    intervalSeconds: Math.max(3, Math.round(movingInterval / 1000)),
    listeners: 60,
  });

  const numberFields = [
    { key: "delay_threshold_min", label: t("delayThreshold"), fallback: defaultSettings.delayThresholdMin, min: 0, max: 120, step: 1 },
    { key: "traffic_factor", label: t("trafficFactor"), fallback: defaultSettings.trafficFactor, min: 0.5, max: 3, step: 0.05 },
    { key: "breadcrumb_retention_days", label: t("retentionDays"), fallback: defaultSettings.breadcrumbRetentionDays, min: 1, max: 365, step: 1 },
    { key: "gps_lost_alert_min", label: t("gpsLostMinutes"), fallback: defaultSettings.gpsLostAlertMin, min: 1, max: 120, step: 1 },
    { key: "stale_trip_hours", label: t("staleTripHours"), fallback: defaultSettings.staleTripHours, min: 1, max: 48, step: 1 },
    { key: "moving_interval_ms", label: "Moving GPS interval (ms)", fallback: defaultSettings.movingIntervalMs, min: 3000, max: 120000, step: 1000 },
    { key: "stationary_interval_ms", label: "Stationary GPS interval (ms)", fallback: defaultSettings.stationaryIntervalMs, min: 5000, max: 300000, step: 1000 },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("settings")}
        description={t("settingsSubtitle")}
        action={
          <Badge variant={isSuper ? "success" : "muted"}>
            {isSuper ? t("saveSettings") : t("scopeNote")}
          </Badge>
        }
      />
      <AdminFeedback locale={locale} saved={query.saved} error={query.error} />

      {!isSuper ? <Alert variant="info" title={t("settingsSubtitle")} /> : null}

      <form action={saveSettingsAction} className="space-y-4">
        <input type="hidden" name="locale" value={locale} />

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <SettingsIcon className="h-4 w-4" aria-hidden />
              {t("counts")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {numberFields.map((field) => (
              <Field key={field.key} label={field.label} htmlFor={field.key}>
                <Input
                  id={field.key}
                  name={field.key}
                  type="number"
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  defaultValue={numberSetting(values, field.key, field.fallback)}
                  disabled={!isSuper}
                  required
                />
              </Field>
            ))}
            <div className="space-y-1.5">
              <Label>{t("manifestShowPhone")}</Label>
              <label className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm">
                <input
                  type="checkbox"
                  name="manifest_show_phone"
                  defaultChecked={booleanSetting(values, "manifest_show_phone", defaultSettings.manifestShowPhone)}
                  disabled={!isSuper}
                  className="h-4 w-4"
                />
                {tc("yes")}
              </label>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("workingDays")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {weekdays.map((day) => (
                <label key={day.iso} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    name="working_days"
                    value={day.iso}
                    defaultChecked={workingDays.includes(day.iso)}
                    disabled={!isSuper}
                    className="h-4 w-4"
                  />
                  {day.label}
                </label>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <Gauge className="h-4 w-4" aria-hidden />
              {t("usageHint")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-sm text-muted-foreground">
              {t("usageHintBody", { messages: estimated.toLocaleString(locale === "bn" ? "bn-BD" : "en-GB") })}
            </p>
          </CardContent>
        </Card>

        {isSuper ? (
          <SubmitButton>
            <SettingsIcon className="h-4 w-4" aria-hidden />
            {t("saveSettings")}
          </SubmitButton>
        ) : null}
      </form>
    </div>
  );
}
