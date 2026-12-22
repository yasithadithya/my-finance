import assert from "node:assert/strict";
import { test } from "node:test";
import { cycleOf } from "@/lib/cycle";
import { lkr, lkr0 } from "@/lib/format";
import { categorise, type TxnCategory } from "@/lib/monthReport";
import { holdBack, moodFor } from "@/lib/mood";
import { buildReminders } from "@/lib/reminders";
import { viewStatements, type InstalmentDue, type StatementView } from "@/lib/statements";
import { allowanceOf, cardUse, dailyOut, inOut, instalmentsInCycle, positionOf, usageLevel, type Part } from "@/lib/totals";
import type { Account, AccountType, InstalmentPlan, Txn } from "@/lib/types";
import { nextPayments, type NextPayment } from "@/lib/upcoming";

const account = (id: string, type: AccountType, balance: number, billing_day: number | null = null) =>
  ({ id, name: id, type, balance, billing_day, due_day: billing_day && 5 }) as Account;
const plan = (p: Partial<InstalmentPlan>) =>
  ({ id: "p", name: "Plan", card_account_id: "Com CC", interest_rate: 0, purchase_txn_id: null, ...p }) as InstalmentPlan;
const add = (parts: Part[]) => Math.round(parts.reduce((s, p) => s + p.value * 100, 0)) / 100;

const today = "2026-12-22";
const cycle = cycleOf(today);
const buds = plan({ name: "Galaxy Buds", total_price: 52900, months: 6, monthly_amount: 8817, first_billing_month: "2026-10-01" });
const dec22 = [
  account("Bank", "bank", 126728.12),
  account("FD", "fd", 263299.51),
  account("BOC CC", "credit_card", -92959.54, 15),
  account("Com CC", "credit_card", -34530, 15),
];

test("22 December 2026: both totals match the app, and the breakdown explains the 26,449.00", () => {
  const p = positionOf(dec22, [buds], 0, cycle, today);
  assert.equal(p.canSpend, 25687.58);
  assert.equal(p.net, 262538.09);
  assert.deepEqual(p.counted.map((x) => [x.label, x.value]), [["Accounts", 126728.12], ["BOC CC", -92959.54], ["Com CC", -8081]]);
  assert.deepEqual(p.notCounted.map((x) => [x.label, x.value]), [["Savings / FD", 263299.51], ["Com CC, later instalments", -26449]]);
});

test("every part is shown: counted adds up to can spend, everything to net position", () => {
  const accounts = [...dec22, account("Cash", "cash", 1500.25), account("Amma", "loan", -20000)];
  const phone = plan({ id: "q", card_account_id: "BOC CC", total_price: 60000, months: 12, monthly_amount: 5500, interest_rate: 18, first_billing_month: "2026-12-01" });
  for (const day of ["2026-12-10", today]) {
    const p = positionOf(accounts, [buds, phone], 4321.5, cycle, day);
    assert.equal(add(p.counted), p.canSpend);
    assert.equal(add([...p.counted, ...p.notCounted]), p.net);
    // Independently: every balance in full, minus fixed payments still to pay.
    assert.equal(p.net, Math.round((accounts.reduce((s, a) => s + a.balance!, 0) - 4321.5) * 100) / 100);
    assert.equal(p.notCounted.some((x) => x.key === "Amma"), true);
    // Interest shows only until statement day books it.
    assert.equal(p.notCounted.some((x) => x.key === "BOC CC-interest"), day < "2026-12-15");
  }
});

test("a card in credit is not money to spend", () => {
  const p = positionOf([account("Bank", "bank", 1000), account("Com CC", "credit_card", 250, 15)], [], 0, cycle, today);
  assert.equal(p.canSpend, 1000);
  assert.equal(p.net, 1000);
});

test("on payday the new cycle's instalment starts to count", () => {
  const payday = "2026-12-30";
  const p = positionOf(dec22, [buds], 0, cycleOf(payday), payday);
  assert.equal(p.canSpend, 25687.58 - 8817);
  assert.equal(p.net, 262538.09);
});

test("paying a card isn't money out, but repaying a loan is", () => {
  const byId = new Map([...dec22, account("Amma", "loan", -20000)].map((a) => [a.id, a]));
  const txn = (kind: string, amount: number, from: string | null, to: string | null, id = "t") =>
    ({ id, kind, amount, from_account_id: from, to_account_id: to }) as Txn;
  const list = [
    txn("income", 180000, null, "Bank"),
    txn("expense", 6400, "Com CC", null),
    txn("transfer", 6400, "Bank", "Com CC"),
    txn("transfer", 5000, "Bank", "Amma"),
    txn("transfer", 40000, "Bank", "FD"),
    txn("expense", 52900, "Com CC", null, "buds"),
    txn("adjustment", 70, "Bank", null),
  ];
  const counted = list.map((t) => ({ amount: t.amount, category: categorise(t, byId, [{ ...buds, purchase_txn_id: "buds" }]) as TxnCategory }));
  assert.deepEqual(inOut(counted, 8817), { moneyIn: 180000, out: 6400 + 5000 + 8817, left: 180000 - 20217 });
});

test("instalments count on the statement made in the cycle", () => {
  assert.deepEqual(instalmentsInCycle([buds], dec22, cycle), [{ date: "2026-12-15", amount: 8817 }]);
  assert.deepEqual(instalmentsInCycle([buds], dec22, cycleOf("2027-03-20")), [{ date: "2027-03-15", amount: 8815 }]); // the last one takes the rounding
  assert.deepEqual(instalmentsInCycle([buds], dec22, cycleOf("2027-04-20")), []);
});

test("next payments reach into the next cycle, overdue first", () => {
  const bill = (id: string, due_date: string, remaining: number, late?: StatementView["late"]) =>
    ({ id, account_id: "Com CC", card_name: "Com CC", due_date, remaining, late }) as StatementView;
  const fixed = (id: string, date: string | null, mark = false) => ({ id, name: id, amount: 100, date, mark: mark ? {} : null }) as never;
  const got = nextPayments(
    today,
    cycle,
    [bill("old", "2026-12-05", 0), bill("new", "2027-01-05", 8081, { amount: 7081, since: "2026-12-05" })],
    [fixed("Late", "2026-12-20"), fixed("Paid", "2026-12-24", true), fixed("Any day", null)],
    [fixed("Rent", "2027-01-01"), fixed("Late", "2027-01-20"), fixed("Any day next cycle", null)],
    [{ plan: buds, amount: 8817, due_date: "2027-02-05" } as InstalmentDue],
  );
  assert.deepEqual(got.map((p) => [p.label, p.date, p.overdue]), [
    ["Com CC bill", "2027-01-05", false], // first, because part of it is overdue
    ["Late", "2026-12-20", true],
    ["Any day", null, false],
    ["Rent", "2027-01-01", false],
  ]);
  assert.deepEqual(got[0].late, { amount: 7081, since: "2026-12-05" });
  assert.equal(got[0].href, "/pay?month=2026-12&open=new");
  assert.equal(got[3].href, "/pay?month=2027-01&open=Rent");
});

test("money format: whole rupees and exact cents", () => {
  assert.equal(lkr0(25687.58), "Rs 25,688");
  assert.equal(lkr0(-9999999), "−Rs 9,999,999");
  assert.equal(lkr0(-0.3), "Rs 0");
  assert.equal(lkr(-92959.54), "−Rs 92,959.54");
});

test("daily allowance runs to the day before payday, today included", () => {
  assert.deepEqual(allowanceOf(25687.58, cycle, today), { perDay: 3210, days: 8 }); // 22 to 29 Dec
  assert.deepEqual(allowanceOf(500, cycle, "2026-12-29"), { perDay: 500, days: 1 });
  assert.deepEqual(allowanceOf(31000, cycleOf("2026-12-30"), "2026-12-30"), { perDay: 1000, days: 31 });
  assert.deepEqual(allowanceOf(2800, cycleOf("2027-02-27"), "2027-02-27"), { perDay: 2800, days: 1 });
});

test("no allowance when there's nothing to spend", () => {
  assert.equal(allowanceOf(0, cycle, today), null);
  assert.equal(allowanceOf(-500, cycle, today), null);
});

test("a card's debt splits into billed, new spending and later instalments", () => {
  const bill = (remaining: number) => ({ remaining }) as StatementView;
  const com = { ...dec22[3], credit_limit: 100000 };
  assert.deepEqual(cardUse(com, [buds], bill(6000), today), { owed: 34530, pct: 35, left: 65470, billed: 6000, fresh: 2081, later: 26449 });
  const boc = { ...dec22[2], credit_limit: 100000 };
  assert.deepEqual(cardUse(boc, [buds], bill(92959.54), today), { owed: 92959.54, pct: 93, left: 7040.46, billed: 92959.54, fresh: 0, later: 0 });
  // Over the limit, no bill yet, and no limit set.
  assert.equal(cardUse({ ...boc, credit_limit: 90000 }, [], undefined, today).left, -2959.54);
  assert.equal(cardUse(boc, [], undefined, today).fresh, 92959.54);
  assert.equal(cardUse({ ...boc, credit_limit: null }, [], undefined, today).pct, null);
  // Before the statement day, last month's statement decides what's still unbilled.
  assert.equal(cardUse(com, [buds], undefined, "2026-12-10").later, 34530); // 35,266 unbilled, capped at what's owed
});

test("daily spending has a bar for each day and adds up to money out", () => {
  const txns = [
    { date: "2026-11-30", category: "Income" as const, amount: 180000 },
    { date: "2026-11-30", category: "Fixed payment" as const, amount: 1500.5 },
    { date: "2026-12-05", category: "Card payment" as const, amount: 9000 },
    { date: "2026-12-05", category: "Other spending" as const, amount: 250 },
    { date: "2026-12-29", category: "Loan payment" as const, amount: 5000 },
  ];
  const instalments = instalmentsInCycle([buds], dec22, cycle);
  const days = dailyOut(txns, instalments, cycle);
  assert.equal(days.length, 30);
  assert.equal(days[0].amount, 1500.5);
  assert.equal(days[15].amount, 8817);
  assert.equal(days[29].date, "2026-12-29");
  assert.equal(days.reduce((s, d) => s + d.amount, 0), inOut(txns, 8817).out);
  assert.equal(dailyOut([], [], cycleOf("2027-03-01")).length, 30); // 28 Feb to 29 Mar
});

test("card usage: neutral below 70%, amber from 70%, red from 90%", () => {
  assert.deepEqual([0, 69, 70, 89, 90, 120].map(usageLevel), ["ok", "ok", "high", "high", "critical", "critical"]);
});

test("the plant can't reach full bloom with a card above 80% or a bill overdue", () => {
  assert.equal(moodFor(40000, 180000), "blooming");
  const card = (balance: number) => ({ ...account("BOC CC", "credit_card", balance, 15), credit_limit: 100000 });
  const pay = (p: Partial<NextPayment>) => ({ label: "Gym", overdue: false, ...p }) as NextPayment;
  assert.equal(holdBack([card(-80000)], [pay({})]), undefined); // exactly 80% is allowed
  assert.equal(holdBack([card(-80000.01)], []), "BOC CC is above 80% of its limit");
  assert.equal(holdBack([card(-100)], [pay({ overdue: true })]), "Gym is overdue");
  assert.equal(holdBack([card(-100)], [pay({ label: "BOC CC bill", late: { amount: 1, since: today } })]), "BOC CC bill is overdue");
  assert.equal(holdBack([{ ...card(-90000), credit_limit: null }], []), undefined);
});

const boc = dec22[2];
/** Views for BOC CC, newest first, after the given payments. */
const billsAfter = (balances: [string, string, number][], payments: [string, number][], on = today) =>
  viewStatements(
    [boc],
    balances.map(([statement_date, due_date, statement_balance]) => ({ id: statement_date, account_id: boc.id, statement_date, due_date, statement_balance }) as StatementView),
    payments.map(([date, amount]) => ({ date, amount, from_account_id: "Bank", to_account_id: boc.id })),
    [],
    on,
  );
const NOV: [string, string, number] = ["2026-11-15", "2026-12-05", 5000];
const toPay = (list: StatementView[]) => list.reduce((s, b) => s + b.remaining, 0);

test("bills paid on time", () => {
  const list = billsAfter([NOV, ["2026-12-15", "2027-01-05", 3000]], [["2026-12-01", 5000]]);
  assert.deepEqual(list.map((b) => [b.status, b.remaining, b.late]), [["due", 3000, undefined], ["paid", 0, undefined]]);
  assert.equal(billsAfter([NOV], [], "2026-12-06")[0].status, "overdue"); // before the next statement it stands on its own
});

test("a late bill counts once, on the statement that includes it", () => {
  const DEC: [string, string, number] = ["2026-12-15", "2027-01-05", 8000]; // the 5,000 plus 3,000 new
  const none = billsAfter([NOV, DEC], []);
  assert.equal(toPay(none), 8000); // not 13,000
  assert.deepEqual(none[0].late, { amount: 5000, since: "2026-12-05" });
  assert.deepEqual([none[1].status, none[1].remaining, none[1].carried], ["carried", 0, { amount: 5000, to: "2026-12-15" }]);

  // A payment since then settles the late part first.
  const some = billsAfter([NOV, DEC], [["2026-12-20", 2000]]);
  assert.equal(toPay(some), 6000);
  assert.equal(some[0].late?.amount, 3000);

  const caughtUp = billsAfter([NOV, DEC], [["2026-12-20", 5000]]);
  assert.deepEqual(caughtUp.map((b) => [b.status, b.remaining, b.late]), [["due", 3000, undefined], ["paid", 0, undefined]]);
});

test("a bill left for two statements still counts once", () => {
  const list = billsAfter([NOV, ["2026-12-15", "2027-01-05", 8000], ["2027-01-15", "2027-02-05", 9000]], [["2026-12-20", 1000]], "2027-01-20");
  assert.equal(toPay(list), 9000);
  assert.deepEqual(list.map((b) => b.status), ["due", "carried", "carried"]);
  assert.deepEqual(list[0].late, { amount: 7000, since: "2027-01-05" });
  // Paying the newest in full clears them all.
  const cleared = billsAfter([NOV, ["2026-12-15", "2027-01-05", 8000], ["2027-01-15", "2027-02-05", 9000]], [["2027-01-18", 9000]], "2027-01-20");
  assert.deepEqual(cleared.map((b) => b.status), ["paid", "paid", "paid"]);
});

test("one reminder for a late bill, not two", () => {
  const list = billsAfter([NOV, ["2026-12-15", "2027-01-05", 8000]], []);
  const got = buildReminders(today, list, [], []);
  assert.deepEqual(got.map((r) => [r.title, r.push]), [["BOC CC bill is overdue", true]]);
  assert.match(got[0].body, /5,000\.00 was due 5 Dec.*8,000\.00 bill due 5 Jan/);
});
