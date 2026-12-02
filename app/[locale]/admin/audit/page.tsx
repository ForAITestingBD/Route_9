import { ScrollText } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import { EmptyState, PageHeader, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function AdminAuditPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await requireRole(locale, ["super_admin", "transport_admin"]);
  const t = await getTranslations({ locale, namespace: "admin" });
  const tc = await getTranslations({ locale, namespace: "common" });

  const { data: logs } = await session.supabase
    .from("audit_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  const actorIds = [...new Set((logs ?? []).map((log) => log.actor_id).filter(Boolean))] as string[];
  const { data: actors } = actorIds.length
    ? await session.supabase
        .from("profiles")
        .select("id, full_name, employee_code")
        .in("id", actorIds)
    : { data: [] as Array<{ id: string; full_name: string; employee_code: string }> };
  const actorMap = new Map((actors ?? []).map((actor) => [actor.id, actor]));

  return (
    <div className="space-y-4">
      <PageHeader title={t("audit")} description={t("auditSubtitle")} />

      {(logs ?? []).length === 0 ? (
        <EmptyState title={t("audit")} description={t("auditSubtitle")} />
      ) : (
        <TableWrap>
          <Table>
            <thead>
              <tr>
                <Th>{tc("date")}</Th>
                <Th>{tc("employee")}</Th>
                <Th>{tc("actions")}</Th>
                <Th>{tc("details")}</Th>
              </tr>
            </thead>
            <tbody>
              {(logs ?? []).map((log) => {
                const actor = log.actor_id ? actorMap.get(log.actor_id) : null;
                const before = log.before ? JSON.stringify(log.before) : null;
                const after = log.after ? JSON.stringify(log.after) : null;
                return (
                  <tr key={log.id}>
                    <Td className="whitespace-nowrap text-xs">{formatDateTime(log.created_at, locale)}</Td>
                    <Td className="text-xs">
                      {actor ? (
                        <>
                          <span className="block font-medium">{actor.full_name}</span>
                          <span className="text-muted-foreground">{actor.employee_code}</span>
                        </>
                      ) : (
                        tc("notSet")
                      )}
                    </Td>
                    <Td>
                      <Badge variant="outline">{log.action}</Badge>
                      <span className="ms-1 text-xs text-muted-foreground">
                        {log.entity_type}
                        {log.entity_id ? `:${log.entity_id.slice(0, 8)}` : ""}
                      </span>
                    </Td>
                    <Td className="max-w-xs text-[11px] text-muted-foreground">
                      {after ? <p className="line-clamp-2 break-all">{after}</p> : null}
                      {before && !after ? <p className="line-clamp-2 break-all">{before}</p> : null}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </TableWrap>
      )}

      <p className="flex items-center gap-1 text-xs text-muted-foreground">
        <ScrollText className="h-3.5 w-3.5" aria-hidden />
        {t("auditSubtitle")}
      </p>
    </div>
  );
}
