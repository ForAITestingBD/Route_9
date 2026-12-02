import { z } from "zod";
import {
  MAX_SEAT_COLUMNS,
  MAX_SEAT_ROWS,
  MAX_SEATS,
  SEAT_LAYOUT_VERSION,
  type SeatLayout,
} from "@/lib/seat-layout";

const seatPositionSchema = z.object({
  number: z.number().int().min(1).max(MAX_SEATS),
  row: z.number().int().min(1).max(MAX_SEAT_ROWS),
  column: z.number().int().min(1).max(MAX_SEAT_COLUMNS),
});

const seatLayoutSchema = z
  .object({
    version: z.literal(SEAT_LAYOUT_VERSION),
    rows: z.number().int().min(1).max(MAX_SEAT_ROWS),
    columns: z.number().int().min(1).max(MAX_SEAT_COLUMNS),
    aisleAfter: z
      .number()
      .int()
      .min(1)
      .max(MAX_SEAT_COLUMNS - 1)
      .nullable(),
    seats: z.array(seatPositionSchema).min(1).max(MAX_SEATS),
  })
  .superRefine((layout, context) => {
    if (layout.aisleAfter !== null && layout.aisleAfter >= layout.columns) {
      context.addIssue({
        code: "custom",
        message: "Aisle must be inside the grid",
        path: ["aisleAfter"],
      });
    }

    if (layout.seats.length > layout.rows * layout.columns) {
      context.addIssue({
        code: "custom",
        message: "More seats than grid positions",
        path: ["seats"],
      });
    }

    const numbers = new Set<number>();
    const positions = new Set<string>();

    for (const [index, seat] of layout.seats.entries()) {
      if (seat.row > layout.rows || seat.column > layout.columns) {
        context.addIssue({
          code: "custom",
          message: "Seat is outside the grid",
          path: ["seats", index],
        });
      }
      if (numbers.has(seat.number)) {
        context.addIssue({
          code: "custom",
          message: "Duplicate seat number",
          path: ["seats", index, "number"],
        });
      }
      numbers.add(seat.number);

      const position = `${seat.row}:${seat.column}`;
      if (positions.has(position)) {
        context.addIssue({
          code: "custom",
          message: "Two seats in the same position",
          path: ["seats", index],
        });
      }
      positions.add(position);
    }
  });

/**
 * Parses a stored layout. When `capacity` is supplied, the plan must contain exactly the seat
 * numbers 1..capacity, otherwise it is unusable and callers should fall back to the default grid.
 */
export function parseSeatLayout(value: unknown, capacity?: number): SeatLayout | null {
  const result = seatLayoutSchema.safeParse(value);
  if (!result.success) return null;

  const layout = result.data as SeatLayout;

  if (capacity !== undefined) {
    if (
      !Number.isInteger(capacity) ||
      capacity < 1 ||
      layout.seats.length !== capacity ||
      layout.seats.some((seat) => seat.number > capacity)
    ) {
      return null;
    }
  }

  return layout;
}

export function seatLayoutFits(value: unknown, capacity: number): boolean {
  return parseSeatLayout(value, capacity) !== null;
}
