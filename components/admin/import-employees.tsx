"use client";

import { useState, useTransition } from "react";
import { Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  importEmployeeRows,
  previewEmployeeImport,
  type ImportResult,
  type ImportRowResult,
} from "@/lib/actions/admin/employees";
import { downloadText, parseCsv, toCsv } from "@/lib/csv";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Table, TableWrap, Td, Th } from "@/components/ui/table";

type ImportState = ImportResult & {
  imported?: number;
  updated?: number;
  failed?: number;
  credentials?: Array<{ employeeCode: string; fullName: string; password: string }>;
};

export function ImportEmployees({ locale }: { locale: string }) {
  const t = useTranslations("admin");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const [text, setText] = useState("");
  const [state, setState] = useState<ImportState | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const errorKey = (key?: string) =>
    key === "duplicateEmployeeCode"
      ? te("duplicateEmployeeCode")
      : key === "noSecretKey"
        ? te("noSecretKey")
        : key === "unauthorized"
          ? te("unauthorized")
          : key === "notFound"
            ? te("notFound")
            : key === "invalidInput"
              ? te("invalidInput")
              : key === "importEmpty"
                ? te("importEmpty")
                : key === "tooManyRows"
                  ? te("tooManyRows")
                  : key
                    ? te("generic")
                    : null;

  const rowsFromText = () => parseCsv(text).rows;

  const preview = () => {
    const rows = rowsFromText();
    if (rows.length === 0) {
      setState({ error: "importEmpty" });
      return;
    }
    startTransition(async () => {
      const result = await previewEmployeeImport(locale, rows);
      setState(result);
    });
  };

  const runImport = () => {
    const rows = rowsFromText();
    if (rows.length === 0) {
      setState({ error: "importEmpty" });
      return;
    }
    startTransition(async () => {
      const result = await importEmployeeRows(locale, rows);
      setState(result);
    });
  };

  const onFile = async (file: File | null) => {
    if (!file) return;
    setFileName(file.name);
    const content = await file.text();
    setText(content);
    setState(null);
  };

  const rows: ImportRowResult[] = state?.rows ?? [];
  const canImport = state?.canImport && rows.some((row) => row.status === "ok") && !pending;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <FileSpreadsheet className="h-4 w-4" aria-hidden />
          {t("importTitle")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">{t("importHelp")}</p>

        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label={tc("upload")} htmlFor="csv_file">
            <Input
              id="csv_file"
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => void onFile(event.target.files?.[0] ?? null)}
            />
          </Field>
          <p className="text-xs text-muted-foreground">{fileName ?? "—"}</p>
        </div>

        <Field label={`${tc("upload")} (paste CSV)`} htmlFor="csv_text">
          <Textarea
            id="csv_text"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setState(null);
            }}
            rows={6}
            placeholder={"employee_code,full_name,phone,department,designation,office_code,role\nAPL1234,Md. Example,+8801XXXXXXXXX,IT,Officer,HEAD,employee"}
            className="font-mono text-xs"
          />
        </Field>

        {state?.error ? <Alert variant="danger" title={errorKey(state.error) ?? te("generic")} /> : null}

        {rows.length > 0 ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge variant="success">{t("rowsOk")}: {rows.filter((row) => row.status === "ok").length}</Badge>
              <Badge variant="danger">{t("rowsFailed")}: {rows.filter((row) => row.status === "error").length}</Badge>
              {typeof state?.imported === "number" ? (
                <Badge variant="outline">
                  {t("created")} {state.imported} · {t("updated")} {state.updated} · {t("actionFailed")} {state.failed}
                </Badge>
              ) : null}
            </div>

            <TableWrap>
              <Table className="min-w-[560px]">
                <thead>
                  <tr>
                    <Th>#</Th>
                    <Th>{t("employeeCode")}</Th>
                    <Th>{t("fullName")}</Th>
                    <Th>{tc("status")}</Th>
                    <Th>{tc("actions")}</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.row}>
                      <Td>{row.row}</Td>
                      <Td className="font-mono text-xs">{row.employeeCode}</Td>
                      <Td>{row.fullName}</Td>
                      <Td>
                        <Badge variant={row.status === "ok" ? "success" : "danger"}>
                          {row.status === "ok" ? (row.action === "update" ? t("updated") : t("rowsOk")) : errorKey(row.error)}
                        </Badge>
                      </Td>
                      <Td className="text-xs">{row.action ?? "—"}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          </div>
        ) : null}

        {state?.credentials && state.credentials.length > 0 ? (
          <Alert variant="success" title={t("credentialsTitle")}>
            <p>{t("credentialsHint")}</p>
            <Button
              className="mt-2"
              size="sm"
              variant="outline"
              onClick={() =>
                downloadText(
                  `aristo-route-credentials-${new Date().toISOString().slice(0, 10)}.csv`,
                  toCsv(
                    ["employee_code", "full_name", "temporary_password"],
                    state.credentials!.map((row) => [row.employeeCode, row.fullName, row.password]),
                  ),
                )
              }
            >
              <Download className="h-4 w-4" aria-hidden />
              {t("downloadCredentials")}
            </Button>
          </Alert>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={preview} disabled={pending || text.trim().length === 0}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FileSpreadsheet className="h-4 w-4" aria-hidden />}
            {t("dryRun")}
          </Button>
          <Button onClick={runImport} disabled={!canImport}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Upload className="h-4 w-4" aria-hidden />}
            {t("confirmImport")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
