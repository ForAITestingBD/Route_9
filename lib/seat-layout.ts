/**
 * Seat plan geometry stored in `vehicles.seat_layout`.
 *
 * A plan is a rectangular grid of positions. `aisleAfter` is a visual gap after that column
 * (null = no aisle). Seat numbers are explicit and move with the seat, so admins can reshape
 * the plan without renumbering unless they ask for it.
 */

export const SEAT_LAYOUT_VERSION = 1;
export const MAX_SEAT_ROWS = 30;
export const MAX_SEAT_COLUMNS = 8;
export const MAX_SEATS = 120;

export type SeatPosition = {
  number: number;
  row: number;
  column: number;
};

export type SeatLayout = {
  version: typeof SEAT_LAYOUT_VERSION;
  rows: number;
  columns: number;
  aisleAfter: number | null;
  seats: SeatPosition[];
};

export function cellKey(row: number, column: number): string {
  return `${row}:${column}`;
}

export function seatAt(layout: SeatLayout, row: number, column: number): SeatPosition | null {
  return layout.seats.find((seat) => seat.row === row && seat.column === column) ?? null;
}

/**
 * The starting point for a vehicle: 2+2 with a centre aisle. Small vehicles simply use fewer
 * columns. Row-major numbering (1 at the front-left).
 */
export function defaultSeatLayout(capacity: number): SeatLayout {
  const seats = Math.min(MAX_SEATS, Math.max(1, Math.trunc(capacity)));
  const columns = seats >= 4 ? 4 : seats;
  const aisleAfter = columns === 4 ? 2 : null;
  const rows = Math.ceil(seats / columns);

  return {
    version: SEAT_LAYOUT_VERSION,
    rows,
    columns,
    aisleAfter,
    seats: Array.from({ length: seats }, (_, index) => ({
      number: index + 1,
      row: Math.floor(index / columns) + 1,
      column: (index % columns) + 1,
    })),
  };
}

/**
 * Moves a seat to a position. An occupied target is a swap; an empty target is a move.
 * Out-of-range targets leave the layout unchanged.
 */
export function moveSeat(
  layout: SeatLayout,
  number: number,
  row: number,
  column: number,
): SeatLayout {
  if (row < 1 || row > layout.rows || column < 1 || column > layout.columns) return layout;

  const seat = layout.seats.find((item) => item.number === number);
  if (!seat || (seat.row === row && seat.column === column)) return layout;

  const target = seatAt(layout, row, column);

  return {
    ...layout,
    seats: layout.seats.map((item) => {
      if (item.number === number) return { ...item, row, column };
      if (target && item.number === target.number) {
        return { ...item, row: seat.row, column: seat.column };
      }
      return item;
    }),
  };
}

/**
 * Rebuilds a layout by placing the given seat numbers in reading order. Extra cells stay empty.
 * Returns null when the grid or aisle is invalid or cannot hold every seat.
 */
export function fillSeatLayout(
  rows: number,
  columns: number,
  aisleAfter: number | null,
  numbers: number[],
): SeatLayout | null {
  if (
    !Number.isInteger(rows) ||
    !Number.isInteger(columns) ||
    rows < 1 ||
    rows > MAX_SEAT_ROWS ||
    columns < 1 ||
    columns > MAX_SEAT_COLUMNS
  ) {
    return null;
  }

  if (
    aisleAfter !== null &&
    (!Number.isInteger(aisleAfter) || aisleAfter < 1 || aisleAfter >= columns)
  ) {
    return null;
  }

  if (numbers.length < 1 || numbers.length > rows * columns) return null;
  if (new Set(numbers).size !== numbers.length) return null;

  const ordered = [...numbers].sort((a, b) => a - b);

  return {
    version: SEAT_LAYOUT_VERSION,
    rows,
    columns,
    aisleAfter,
    seats: ordered.map((number, index) => ({
      number,
      row: Math.floor(index / columns) + 1,
      column: (index % columns) + 1,
    })),
  };
}

/**
 * Changes the grid while keeping every seat. Seats that fall outside the new grid are moved to
 * the first free positions in row-major order. Returns null when the grid cannot hold them all.
 */
export function resizeSeatLayout(
  layout: SeatLayout,
  rows: number,
  columns: number,
  aisleAfter: number | null,
): SeatLayout | null {
  if (
    !Number.isInteger(rows) ||
    !Number.isInteger(columns) ||
    rows < 1 ||
    rows > MAX_SEAT_ROWS ||
    columns < 1 ||
    columns > MAX_SEAT_COLUMNS
  ) {
    return null;
  }

  if (
    aisleAfter !== null &&
    (!Number.isInteger(aisleAfter) || aisleAfter < 1 || aisleAfter >= columns)
  ) {
    return null;
  }

  if (rows * columns < layout.seats.length) return null;

  const kept: SeatPosition[] = [];
  const overflow: SeatPosition[] = [];
  const occupied = new Set<string>();

  for (const seat of layout.seats) {
    if (seat.row <= rows && seat.column <= columns) {
      kept.push(seat);
      occupied.add(cellKey(seat.row, seat.column));
    } else {
      overflow.push(seat);
    }
  }

  overflow.sort((a, b) => a.number - b.number);
  const movable = [...overflow];
  for (let row = 1; row <= rows && movable.length > 0; row += 1) {
    for (let column = 1; column <= columns && movable.length > 0; column += 1) {
      if (occupied.has(cellKey(row, column))) continue;
      const seat = movable.shift();
      if (!seat) break;
      kept.push({ ...seat, row, column });
      occupied.add(cellKey(row, column));
    }
  }

  if (movable.length > 0) return null;

  return {
    ...layout,
    rows,
    columns,
    aisleAfter,
    seats: kept,
  };
}

/** Renumber all seats 1..N in reading order (row, then column). */
export function renumberSeatLayout(layout: SeatLayout): SeatLayout {
  const ordered = [...layout.seats].sort(
    (a, b) => a.row - b.row || a.column - b.column || a.number - b.number,
  );

  return {
    ...layout,
    seats: ordered.map((seat, index) => ({ ...seat, number: index + 1 })),
  };
}

/** Seat numbers in ascending order (the set is validated to be 1..capacity before saving). */
export function seatNumbers(layout: SeatLayout): number[] {
  return layout.seats.map((seat) => seat.number).sort((a, b) => a - b);
}
