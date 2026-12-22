import assert from "node:assert/strict";
import { test } from "node:test";
import { cycleOf, datesIn, fixedInCycle, nextCycle, statementMonthIn } from "@/lib/cycle";
import { addDays, todayColombo } from "@/lib/format";
import type { ChecklistItem } from "@/lib/reminders";

const range = (date: string) => {
  const c = cycleOf(date);
  return `${c.start} to ${c.end}`;
};

test("an ordinary cycle runs from the 30th to the 29th", () => {
  assert.equal(range("2026-12-22"), "2026-11-30 to 2026-12-29");
  assert.equal(range("2026-11-30"), "2026-11-30 to 2026-12-29");
  assert.equal(range("2026-12-29"), "2026-11-30 to 2026-12-29");
});

test("the 31st is in the cycle that began the day before", () => {
  assert.equal(range("2026-08-31"), "2026-08-30 to 2026-09-29");
});

test("year end", () => {
  assert.equal(range("2026-12-30"), "2026-12-30 to 2027-01-29");
  assert.equal(range("2026-12-31"), "2026-12-30 to 2027-01-29");
  assert.equal(range("2027-01-01"), "2026-12-30 to 2027-01-29");
  assert.equal(nextCycle(cycleOf("2026-12-22")).start, "2026-12-30");
});

test("February starts on its last day", () => {
  assert.equal(range("2027-02-27"), "2027-01-30 to 2027-02-27");
  assert.equal(range("2027-02-28"), "2027-02-28 to 2027-03-29");
  assert.equal(range("2027-03-29"), "2027-02-28 to 2027-03-29");
  assert.equal(range("2027-03-30"), "2027-03-30 to 2027-04-29");
});

test("February in a leap year", () => {
  assert.equal(range("2028-02-28"), "2028-01-30 to 2028-02-28");
  assert.equal(range("2028-02-29"), "2028-02-29 to 2028-03-29");
});

test("every day for five years is in exactly one cycle, with no gaps", () => {
  let c = cycleOf("2026-01-01");
  for (let d = "2026-01-01"; d < "2031-01-01"; d = addDays(d, 1)) {
    if (d === c.next) c = nextCycle(c);
    assert.deepEqual(cycleOf(d), c, d);
    assert.ok(d >= c.start && d <= c.end, d);
  }
});

test("today is the date in Colombo, not UTC", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-29T18:29:59Z") });
  assert.equal(todayColombo(), "2026-12-29");
  t.mock.timers.setTime(Date.parse("2026-12-29T18:30:00Z")); // midnight in Colombo: payday
  assert.equal(todayColombo(), "2026-12-30");
  assert.equal(cycleOf(todayColombo()).start, "2026-12-30");
});

test("monthly days land inside the cycle", () => {
  assert.deepEqual(datesIn(cycleOf("2026-12-22"), 5), ["2026-12-05"]);
  assert.deepEqual(datesIn(cycleOf("2026-12-22"), 31), ["2026-11-30"]);
  assert.deepEqual(datesIn(cycleOf("2027-02-10"), 28), []); // 28 Jan was before it, 28 Feb starts the next
  assert.deepEqual(datesIn(cycleOf("2027-03-10"), 28), ["2027-02-28", "2027-03-28"]);
});

test("the last statement made by the end of the cycle", () => {
  assert.equal(statementMonthIn(cycleOf("2026-12-22"), 15), "2026-12");
  assert.equal(statementMonthIn(cycleOf("2026-12-30"), 15), "2027-01");
  assert.equal(statementMonthIn(cycleOf("2026-12-22"), 30), "2026-11");
  assert.equal(statementMonthIn(cycleOf("2026-12-22"), null), "2026-12");
});

test("each fixed payment uses the tick of the month it falls in", () => {
  const item = (id: string, due_day: number | null, mark = false) => ({ id, name: id, amount: 100, due_day, mark: mark ? {} : null }) as unknown as ChecklistItem;
  const month = (mark: boolean) => [item("rent", 1, mark), item("phone", 30, mark), item("bus", null, mark)];
  const got = fixedInCycle(cycleOf("2026-12-22"), new Map([["2026-11", month(true)], ["2026-12", month(false)]]));
  assert.deepEqual(got.map((i) => [i.id, i.date, !!i.mark]), [
    ["phone", "2026-11-30", true],
    ["rent", "2026-12-01", false],
    ["bus", null, false],
  ]);
});
