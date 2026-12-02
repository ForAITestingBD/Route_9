import { describe, expect, it } from "vitest";
import {
  defaultSeatLayout,
  fillSeatLayout,
  moveSeat,
  renumberSeatLayout,
  resizeSeatLayout,
  seatAt,
  seatNumbers,
} from "@/lib/seat-layout";
import { parseSeatLayout, seatLayoutFits } from "@/lib/validation/seat-layout";

describe("defaultSeatLayout", () => {
  it("builds a 2+2 plan for a 40-seat bus", () => {
    const layout = defaultSeatLayout(40);

    expect(layout).toMatchObject({ rows: 10, columns: 4, aisleAfter: 2 });
    expect(layout.seats).toHaveLength(40);
    expect(layout.seats[0]).toEqual({ number: 1, row: 1, column: 1 });
    expect(layout.seats[3]).toEqual({ number: 4, row: 1, column: 4 });
    expect(layout.seats[39]).toEqual({ number: 40, row: 10, column: 4 });
  });

  it("keeps small vehicles compact without an aisle", () => {
    const layout = defaultSeatLayout(2);

    expect(layout).toMatchObject({ rows: 1, columns: 2, aisleAfter: null });
    expect(seatNumbers(layout)).toEqual([1, 2]);
  });

  it("fills the last row only with the remaining seats", () => {
    const layout = defaultSeatLayout(5);

    expect(layout).toMatchObject({ rows: 2, columns: 4, aisleAfter: 2 });
    expect(layout.seats.at(-1)).toEqual({ number: 5, row: 2, column: 1 });
  });
});

describe("fillSeatLayout", () => {
  it("fills seats in reading order and leaves the rest of the grid empty", () => {
    const layout = fillSeatLayout(
      10,
      3,
      2,
      Array.from({ length: 15 }, (_, index) => index + 1),
    );

    expect(layout).not.toBeNull();
    expect(layout).toMatchObject({ rows: 10, columns: 3, aisleAfter: 2 });
    expect(layout!.seats).toHaveLength(15);
    expect(layout!.seats[0]).toEqual({ number: 1, row: 1, column: 1 });
    expect(layout!.seats[2]).toEqual({ number: 3, row: 1, column: 3 });
    expect(layout!.seats[3]).toEqual({ number: 4, row: 2, column: 1 });
    expect(layout!.seats[14]).toEqual({ number: 15, row: 5, column: 3 });
  });

  it("places seat numbers in ascending order", () => {
    const layout = fillSeatLayout(2, 3, null, [5, 2, 9]);

    expect(layout!.seats).toEqual([
      { number: 2, row: 1, column: 1 },
      { number: 5, row: 1, column: 2 },
      { number: 9, row: 1, column: 3 },
    ]);
  });

  it("refuses a grid that cannot hold every seat", () => {
    expect(
      fillSeatLayout(
        10,
        3,
        2,
        Array.from({ length: 31 }, (_, index) => index + 1),
      ),
    ).toBeNull();
  });

  it("rejects invalid grids, aisles and duplicate numbers", () => {
    expect(fillSeatLayout(0, 3, null, [1])).toBeNull();
    expect(fillSeatLayout(2, 3, 3, [1])).toBeNull();
    expect(fillSeatLayout(2, 3, null, [1, 1])).toBeNull();
  });
});

describe("moveSeat", () => {
  it("moves a seat to an empty position", () => {
    const layout = defaultSeatLayout(9);
    const moved = moveSeat(layout, 3, 3, 2);

    expect(seatAt(moved, 3, 2)?.number).toBe(3);
    expect(seatAt(moved, 1, 3)).toBeNull();
  });

  it("swaps seats when the target is occupied", () => {
    const layout = defaultSeatLayout(8);
    const moved = moveSeat(layout, 1, 2, 1);

    expect(seatAt(moved, 2, 1)?.number).toBe(1);
    expect(seatAt(moved, 1, 1)?.number).toBe(5);
    expect(moved.seats).toHaveLength(8);
  });

  it("ignores out-of-range positions", () => {
    const layout = defaultSeatLayout(8);
    expect(moveSeat(layout, 1, 0, 1)).toBe(layout);
    expect(moveSeat(layout, 1, 1, 99)).toBe(layout);
  });
});

describe("resizeSeatLayout", () => {
  it("moves seats that fall outside a smaller grid", () => {
    const layout = defaultSeatLayout(12);
    const resized = resizeSeatLayout(layout, 2, 6, 3);

    expect(resized).not.toBeNull();
    expect(resized!.rows).toBe(2);
    expect(resized!.seats).toHaveLength(12);
    expect(new Set(resized!.seats.map((seat) => `${seat.row}:${seat.column}`)).size).toBe(12);
  });

  it("refuses a grid with fewer cells than seats", () => {
    expect(resizeSeatLayout(defaultSeatLayout(12), 2, 4, 2)).toBeNull();
    expect(resizeSeatLayout(defaultSeatLayout(8), 2, 4, 2)).not.toBeNull();
    expect(resizeSeatLayout(defaultSeatLayout(9), 2, 4, 2)).toBeNull();
  });

  it("rejects an aisle outside the grid", () => {
    expect(resizeSeatLayout(defaultSeatLayout(8), 2, 4, 4)).toBeNull();
    expect(resizeSeatLayout(defaultSeatLayout(8), 2, 4, 0)).toBeNull();
  });
});

describe("renumberSeatLayout", () => {
  it("renumbers in reading order", () => {
    const layout = moveSeat(defaultSeatLayout(9), 1, 3, 4);
    const renumbered = renumberSeatLayout(layout);

    expect(renumbered.seats.find((seat) => seat.row === 3 && seat.column === 4)?.number).toBe(9);
    expect(seatNumbers(renumbered)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
});

describe("parseSeatLayout", () => {
  it("accepts a generated plan for the matching capacity", () => {
    const layout = defaultSeatLayout(40);

    expect(parseSeatLayout(layout, 40)).toEqual(layout);
    expect(seatLayoutFits(layout, 40)).toBe(true);
  });

  it("rejects the empty default object", () => {
    expect(parseSeatLayout({})).toBeNull();
  });

  it("rejects a plan that does not match capacity", () => {
    const layout = defaultSeatLayout(40);

    expect(parseSeatLayout(layout, 39)).toBeNull();
    expect(parseSeatLayout(layout, 41)).toBeNull();
  });

  it("rejects duplicate numbers and positions", () => {
    const layout = defaultSeatLayout(4);

    const duplicateNumber = structuredClone(layout);
    duplicateNumber.seats[1].number = 1;
    expect(parseSeatLayout(duplicateNumber)).toBeNull();

    const duplicatePosition = structuredClone(layout);
    duplicatePosition.seats[1].row = 1;
    duplicatePosition.seats[1].column = 1;
    expect(parseSeatLayout(duplicatePosition)).toBeNull();
  });

  it("rejects seats outside the grid and an invalid aisle", () => {
    const outside = defaultSeatLayout(4);
    outside.seats[0].row = 9;
    expect(parseSeatLayout(outside)).toBeNull();

    const aisle = defaultSeatLayout(4);
    aisle.aisleAfter = 4;
    expect(parseSeatLayout(aisle)).toBeNull();
  });

  it("ignores unknown legacy shapes", () => {
    expect(parseSeatLayout({ left: 2, right: 2, back_row: 5 })).toBeNull();
  });
});
