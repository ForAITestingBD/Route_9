"use client";

import { useMemo, useRef, useState } from "react";
import { Armchair, Grid2x2, Hash, Move, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { saveSeatLayoutAction } from "@/lib/actions/admin/seat-layout";
import { SubmitButton } from "@/components/admin/submit-button";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import {
  MAX_SEAT_COLUMNS,
  MAX_SEAT_ROWS,
  defaultSeatLayout,
  fillSeatLayout,
  moveSeat,
  renumberSeatLayout,
  seatAt,
  type SeatLayout,
} from "@/lib/seat-layout";

type SeatBuilderProps = {
  locale: string;
  vehicleId: string;
  capacity: number;
  blockedSeats: number[];
  initialLayout: SeatLayout;
};

export function SeatBuilder({
  locale,
  vehicleId,
  capacity,
  blockedSeats,
  initialLayout,
}: SeatBuilderProps) {
  const t = useTranslations("admin");
  const tc = useTranslations("common");
  const [layout, setLayout] = useState<SeatLayout>(initialLayout);
  const [rows, setRows] = useState(String(initialLayout.rows));
  const [columns, setColumns] = useState(String(initialLayout.columns));
  const [aisle, setAisle] = useState(
    initialLayout.aisleAfter === null ? "none" : String(initialLayout.aisleAfter),
  );
  const [selected, setSelected] = useState<number | null>(null);
  const [notice, setNotice] = useState<{
    text: string;
    tone: "info" | "danger";
  } | null>(null);
  const dragged = useRef<number | null>(null);

  const blocked = useMemo(() => new Set(blockedSeats), [blockedSeats]);

  const syncGridInputs = (next: SeatLayout) => {
    setRows(String(next.rows));
    setColumns(String(next.columns));
    setAisle(next.aisleAfter === null ? "none" : String(next.aisleAfter));
  };

  const selectSeat = (number: number) => {
    setNotice(null);
    setSelected((current) => (current === number ? null : number));
  };

  const placeSelected = (row: number, column: number) => {
    if (selected === null) return;
    setLayout(moveSeat(layout, selected, row, column));
    setSelected(null);
    setNotice(null);
  };

  const applyGrid = () => {
    const requestedRows = Number(rows);
    const requestedColumns = Number(columns);
    const nextAisle = aisle === "none" ? null : Number(aisle);

    if (
      !Number.isInteger(requestedRows) ||
      !Number.isInteger(requestedColumns) ||
      requestedRows < 1 ||
      requestedColumns < 1
    ) {
      setNotice({ text: t("layoutTooSmall"), tone: "danger" });
      return;
    }

    let targetRows = requestedRows;
    let message: string | null = null;

    if (targetRows * requestedColumns < layout.seats.length) {
      targetRows = Math.ceil(layout.seats.length / requestedColumns);

      if (targetRows > MAX_SEAT_ROWS) {
        setNotice({ text: t("layoutTooSmall"), tone: "danger" });
        return;
      }

      message = t("gridRowsExpanded", {
        rows: targetRows,
        seats: layout.seats.length,
      });
    }

    const next = fillSeatLayout(
      targetRows,
      requestedColumns,
      nextAisle,
      layout.seats.map((seat) => seat.number),
    );

    if (!next) {
      setNotice({ text: t("layoutTooSmall"), tone: "danger" });
      return;
    }

    setLayout(next);
    syncGridInputs(next);
    setSelected(null);
    setNotice(message ? { text: message, tone: "info" } : null);
  };

  const resetLayout = () => {
    const next = defaultSeatLayout(capacity);
    setLayout(next);
    syncGridInputs(next);
    setSelected(null);
    setNotice(null);
  };

  const renumber = () => {
    setLayout(renumberSeatLayout(layout));
    setSelected(null);
    setNotice(null);
  };

  const tracks: string[] = [];
  for (let column = 1; column <= layout.columns; column += 1) {
    tracks.push("minmax(0, 1fr)");
    if (layout.aisleAfter === column) tracks.push("1.25rem");
  }
  const trackFor = (column: number) =>
    layout.aisleAfter !== null && column > layout.aisleAfter ? column + 1 : column;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            <Armchair className="h-4 w-4" aria-hidden />
            {t("seatPlan")}
            <span className="text-xs font-normal text-muted-foreground">
              {t("seatPlanSummary", {
                seats: layout.seats.length,
                rows: layout.rows,
                columns: layout.columns,
              })}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-muted-foreground">{t("seatBuilderHint")}</p>

          {notice ? <Alert variant={notice.tone}>{notice.text}</Alert> : null}
          {selected !== null ? (
            <Alert variant="info" title={t("seatSelected", { number: selected })}>
              {t("seatSelectedHint")}
            </Alert>
          ) : null}

          <div className="overflow-x-auto pb-1">
            <div className="mx-auto min-w-[18rem] max-w-md">
              <p className="mb-2 text-center text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                ↑ {t("frontOfVehicle")}
              </p>
              <div
                className="grid gap-2 rounded-2xl border-2 border-border bg-muted/20 p-3"
                style={{
                  gridTemplateColumns: tracks.join(" "),
                  gridTemplateRows: `repeat(${layout.rows}, minmax(4rem, auto))`,
                }}
              >
                {Array.from({ length: layout.rows }, (_, rowIndex) =>
                  Array.from({ length: layout.columns }, (_, columnIndex) => {
                    const row = rowIndex + 1;
                    const column = columnIndex + 1;
                    const seat = seatAt(layout, row, column);
                    const style = { gridColumn: trackFor(column), gridRow: row };
                    const position = `${t("row")} ${row}, ${t("column")} ${column}`;

                    if (!seat) {
                      return (
                        <button
                          key={`${row}:${column}`}
                          type="button"
                          style={style}
                          aria-label={`${t("emptyPosition")} · ${position}`}
                          onClick={() => placeSelected(row, column)}
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={(event) => {
                            event.preventDefault();
                            const number =
                              Number(event.dataTransfer.getData("text/plain")) || dragged.current;
                            dragged.current = null;
                            if (!number) return;
                            setLayout(moveSeat(layout, number, row, column));
                            setSelected(null);
                            setNotice(null);
                          }}
                          className="min-h-16 rounded-lg border border-dashed border-border/60 bg-background/40 hover:border-accent hover:bg-accent/10"
                        />
                      );
                    }

                    const isBlocked = blocked.has(seat.number);
                    const isSelected = selected === seat.number;

                    return (
                      <button
                        key={`${row}:${column}`}
                        type="button"
                        style={style}
                        draggable
                        aria-pressed={isSelected}
                        aria-label={`${t("seatNumber")} ${seat.number} · ${position}${
                          isBlocked ? ` · ${t("blockedSeat")}` : ""
                        }`}
                        title={`${t("seatNumber")} ${seat.number}`}
                        onClick={() => selectSeat(seat.number)}
                        onDragStart={(event) => {
                          dragged.current = seat.number;
                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData("text/plain", String(seat.number));
                        }}
                        onDragEnd={() => {
                          dragged.current = null;
                        }}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                          event.preventDefault();
                          const number =
                            Number(event.dataTransfer.getData("text/plain")) || dragged.current;
                          dragged.current = null;
                          if (!number) return;
                          setLayout(moveSeat(layout, number, row, column));
                          setSelected(null);
                          setNotice(null);
                        }}
                        className={`flex min-h-16 cursor-grab flex-col items-center justify-center gap-0.5 rounded-lg border p-1.5 text-center text-xs transition active:cursor-grabbing ${
                          isSelected
                            ? "border-accent bg-accent/20 text-foreground ring-2 ring-accent"
                            : isBlocked
                              ? "border-border bg-muted text-muted-foreground"
                              : "border-border bg-card hover:bg-muted/50"
                        }`}
                      >
                        <span className="font-bold">{seat.number}</span>
                        <span className="line-clamp-1 leading-tight">
                          {isBlocked ? t("blockedSeat") : tc("seat")}
                        </span>
                      </button>
                    );
                  }),
                )}
              </div>
              {layout.aisleAfter !== null ? (
                <p className="mt-2 text-center text-xs text-muted-foreground">
                  {t("aisleAfter", { column: layout.aisleAfter })}
                </p>
              ) : null}
            </div>
          </div>

          <form
            action={saveSeatLayoutAction}
            className="flex flex-wrap items-center gap-2 border-t border-border pt-4"
          >
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="vehicle_id" value={vehicleId} />
            <input type="hidden" name="seat_layout" value={JSON.stringify(layout)} />
            <SubmitButton>
              <Armchair className="h-4 w-4" aria-hidden />
              {t("saveSeatPlan")}
            </SubmitButton>
            <Button type="button" variant="outline" onClick={resetLayout}>
              <RotateCcw className="h-4 w-4" aria-hidden />
              {t("resetSeatPlan")}
            </Button>
            <Button type="button" variant="outline" onClick={renumber}>
              <Hash className="h-4 w-4" aria-hidden />
              {t("renumberSeats")}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <Grid2x2 className="h-4 w-4" aria-hidden />
            {t("gridSettings")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("rows")} htmlFor="seat_rows">
              <Input
                id="seat_rows"
                type="number"
                min={1}
                max={MAX_SEAT_ROWS}
                value={rows}
                onChange={(event) => setRows(event.target.value)}
              />
            </Field>
            <Field label={t("columns")} htmlFor="seat_columns">
              <Input
                id="seat_columns"
                type="number"
                min={1}
                max={MAX_SEAT_COLUMNS}
                value={columns}
                onChange={(event) => {
                  const value = event.target.value;
                  setColumns(value);
                  const nextColumns = Number(value);
                  if (
                    Number.isInteger(nextColumns) &&
                    nextColumns >= 1 &&
                    aisle !== "none" &&
                    Number(aisle) >= nextColumns
                  ) {
                    setAisle(nextColumns > 1 ? String(nextColumns - 1) : "none");
                  }
                }}
              />
            </Field>
          </div>
          <Field label={t("aisle")} htmlFor="seat_aisle">
            <Select
              id="seat_aisle"
              value={aisle}
              onChange={(event) => setAisle(event.target.value)}
            >
              <option value="none">{t("noAisle")}</option>
              {Array.from(
                { length: Math.max(0, Number(columns) - 1) },
                (_, index) => index + 1,
              ).map((column) => (
                <option key={column} value={column}>
                  {t("aisleAfter", { column })}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="button" variant="secondary" className="w-full" onClick={applyGrid}>
            <Move className="h-4 w-4" aria-hidden />
            {t("applyGrid")}
          </Button>
          <p className="text-xs text-muted-foreground">{t("gridSettingsHint")}</p>
          <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs">
            <p className="flex items-center justify-between gap-2">
              <span>{tc("capacity")}</span>
              <span className="font-bold">{capacity}</span>
            </p>
            <p className="mt-1 flex items-center justify-between gap-2">
              <span>{t("seatsInPlan")}</span>
              <span className="font-bold">{layout.seats.length}</span>
            </p>
            <p className="mt-1 flex items-center justify-between gap-2">
              <span>{t("blockedSeats")}</span>
              <span className="font-bold">{blockedSeats.length}</span>
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
