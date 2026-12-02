import { CheckCircle2, AlertTriangle } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";

export async function AdminFeedback({
  locale,
  saved,
  error,
  count,
}: {
  locale: string;
  saved?: string;
  error?: string;
  count?: string;
}) {
  const t = await getTranslations({ locale, namespace: "admin" });
  const te = await getTranslations({ locale, namespace: "errors" });
  const tc = await getTranslations({ locale, namespace: "common" });

  if (error) {
    const known = [
      "unauthorized",
      "notFound",
      "invalidInput",
      "duplicateEmployeeCode",
      "capacityExceeded",
      "blockedSeat",
      "seatTaken",
      "invalidDateRange",
      "noSecretKey",
      "importEmpty",
      "tooManyRows",
      "wrongRouteStop",
      "generic",
    ];
    const key = known.includes(error) ? error : "generic";
    return (
      <Alert variant="danger" title={te(key)}>
        <span className="inline-flex items-center gap-1">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
          {tc("error")}
        </span>
      </Alert>
    );
  }

  if (!saved) return null;

  return (
    <Alert variant="success" title={count ? t("created") : t("updated")}>
      <span className="inline-flex items-center gap-1">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
        {count ? t("tripCount", { count: Number(count) }) : tc("save")}
      </span>
    </Alert>
  );
}
