"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { addDays, dayIn, monthRange, round2, shiftMonth, todayColombo } from "@/lib/format";
import { sendToSubscriptions, type PushSub } from "@/lib/push";
import { monthlyWithInterest } from "@/lib/statements";
import { CATEGORY_COLORS, CATEGORY_ICONS } from "@/lib/categoryLook";
import { isDebtType, type AccountType, type TxnKind } from "@/lib/types";

/** `values` hands back what was typed: React clears a form after its action, even a refused one. */
export type FormState = { error?: string; values?: Record<string, string> } | undefined;

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
};
const money = (fd: FormData, k: string) => {
  const v = str(fd, k);
  if (v === null) return null;
  const n = Number(v.replace(/[,\s]/g, "")); // allow "1,250" or "1 250"
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
};
const typed = (fd: FormData) => Object.fromEntries([...fd].filter((e): e is [string, string] => typeof e[1] === "string"));
/** The chosen category, only if the form asked (it doesn't until migration 0005 is run). */
const categoryOf = (fd: FormData): { category_id?: string | null } => (fd.has("category_id") ? { category_id: str(fd, "category_id") } : {});
const int = (fd: FormData, k: string) => {
  const v = str(fd, k);
  return v === null ? null : parseInt(v, 10);
};

// ------------------------------------------------------------------ auth

export async function signIn(_: FormState, fd: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: str(fd, "email") ?? "",
    password: (fd.get("password") as string) ?? "",
  });
  if (error) return { error: error.message };
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// ------------------------------------------------------------------ transactions

function readTxn(fd: FormData) {
  const kind = str(fd, "kind") as TxnKind | null;
  const amount = money(fd, "amount");
  const from = str(fd, "from_account_id");
  const to = str(fd, "to_account_id");
  const date = str(fd, "date");
  const note = str(fd, "note");

  if (!kind || !["expense", "income", "transfer"].includes(kind)) return { error: "Pick expense, income or transfer." };
  if (amount === null || Number.isNaN(amount) || amount <= 0) return { error: "Enter an amount above 0." };
  if (!date) return { error: "Pick a date." };

  const row = {
    kind,
    amount,
    date,
    note,
    from_account_id: kind === "income" ? null : from,
    to_account_id: kind === "expense" ? null : to,
    ...categoryOf(fd),
  };
  if (kind !== "income" && !row.from_account_id) return { error: "Pick the account the money comes from." };
  if (kind !== "expense" && !row.to_account_id) return { error: "Pick the account the money goes to." };
  if (kind === "transfer" && row.from_account_id === row.to_account_id) return { error: "From and To can't be the same account." };
  return { row };
}

function revalidateAll() {
  revalidatePath("/", "layout");
}

export async function createTxn(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = readTxn(fd);
  if ("error" in parsed) return { error: parsed.error };
  const supabase = await createClient();
  const { error } = await supabase.from("transactions").insert(parsed.row);
  if (error) return { error: error.message };
  revalidateAll();
  redirect(fd.get("again") === "1" ? "/add?saved=1" : "/");
}

export async function updateTxn(_: FormState, fd: FormData): Promise<FormState> {
  const id = str(fd, "id");
  const parsed = readTxn(fd);
  if ("error" in parsed) return { error: parsed.error };
  const supabase = await createClient();
  const { error } = await supabase.from("transactions").update(parsed.row).eq("id", id!);
  if (error) return { error: error.message };
  revalidateAll();
  redirect(`/transactions?month=${parsed.row.date.slice(0, 7)}`);
}

export async function deleteTxn(fd: FormData) {
  const id = str(fd, "id");
  const month = str(fd, "month");
  const supabase = await createClient();
  // A converted purchase takes its plan with it (the database cascades); remove the plan's interest charges too.
  const { data: plans } = await supabase.from("instalment_plans").select("id").eq("purchase_txn_id", id!);
  await deletePlanCharges(supabase, (plans ?? []).map((p) => p.id));
  await supabase.from("transactions").delete().eq("id", id!);
  revalidateAll();
  redirect(month ? `/transactions?month=${month}` : "/transactions");
}

// ------------------------------------------------------------------ accounts

function readAccount(fd: FormData) {
  const name = str(fd, "name");
  const type = str(fd, "type") as AccountType | null;
  if (!name) return { error: "Give the account a name." };
  if (!type) return { error: "Pick an account type." };

  const creditLimit = money(fd, "credit_limit");
  const available = money(fd, "available_credit");
  let opening = money(fd, "opening_balance") ?? 0;
  if ([creditLimit, available, opening].some((v) => Number.isNaN(v))) return { error: "Amounts must be numbers." };

  // For cards: "available credit" is what the bank app shows; owed = limit − available.
  if (type === "credit_card" && available !== null) {
    if (creditLimit === null) return { error: "Enter the credit limit to use available credit." };
    opening = -(creditLimit - available);
  }

  const billing = int(fd, "billing_day");
  const due = int(fd, "due_day");
  for (const d of [billing, due]) if (d !== null && (d < 1 || d > 31)) return { error: "Days must be 1–31." };

  return {
    row: {
      name,
      type,
      institution: str(fd, "institution"),
      opening_balance: opening,
      opening_date: str(fd, "opening_date") ?? undefined,
      credit_limit: type === "credit_card" ? creditLimit : null,
      billing_day: type === "credit_card" ? billing : null,
      due_day: type === "credit_card" ? due : null,
      interest_rate: ["fd", "credit_card", "loan", "savings"].includes(type) ? money(fd, "interest_rate") : null,
      maturity_date: type === "fd" ? str(fd, "maturity_date") : null,
      archived: fd.get("archived") === "on",
      sort_order: int(fd, "sort_order") ?? 0,
    },
  };
}

export async function createAccount(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = readAccount(fd);
  if ("error" in parsed) return { error: parsed.error };
  const supabase = await createClient();
  const { error } = await supabase.from("accounts").insert(parsed.row);
  if (error) return { error: error.message };
  revalidateAll();
  redirect("/accounts");
}

export async function updateAccount(_: FormState, fd: FormData): Promise<FormState> {
  const id = str(fd, "id");
  const parsed = readAccount(fd);
  if ("error" in parsed) return { error: parsed.error };
  const supabase = await createClient();
  const { error } = await supabase.from("accounts").update(parsed.row).eq("id", id!);
  if (error) return { error: error.message };
  revalidateAll();
  redirect(`/accounts/${id}`);
}

const isYm = (v: string | null): v is string => !!v && /^\d{4}-\d{2}$/.test(v);
const isDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

// ------------------------------------------------------------------ fixed payments (the D tick)

/** Postgres "unique_violation": the row is already there. */
const UNIQUE_VIOLATION = "23505";
/** Matches no row. */
const NO_ID = "00000000-0000-0000-0000-000000000000";

/**
 * Tick a fixed payment for a month. Records the expense unless account is "none".
 * The mark is claimed first (unique per item and month), so a double tap or a
 * retried request finds it taken and records nothing a second time.
 */
export async function tickRecurring(fd: FormData) {
  const itemId = str(fd, "item_id");
  const ym = str(fd, "month");
  const account = str(fd, "account_id");
  const amount = money(fd, "amount");
  const date = str(fd, "date") ?? todayColombo();
  if (!itemId || !isYm(ym) || !account) return;
  if (account !== "none" && (!amount || Number.isNaN(amount) || amount <= 0)) return;
  const supabase = await createClient();

  const { data: mark, error: claimError } = await supabase
    .from("recurring_marks")
    .insert({ recurring_item_id: itemId, month: monthRange(ym).start, transaction_id: null })
    .select("id")
    .single();
  if (claimError) {
    if (claimError.code !== UNIQUE_VIOLATION) throw new Error(claimError.message);
    // Already ticked (e.g. a second tap): nothing more to record.
    revalidateAll();
    redirect(`/pay?month=${ym}`);
  }

  if (account !== "none") {
    const { data: item } = await supabase.from("recurring_items").select("*").eq("id", itemId).maybeSingle();
    const { data, error } = await supabase
      .from("transactions")
      .insert({
        kind: "expense",
        amount,
        date,
        from_account_id: account,
        recurring_item_id: itemId,
        note: item?.name ?? null,
        ...(item?.category_id ? { category_id: item.category_id } : {}),
      })
      .select("id")
      .single();
    if (error) {
      await supabase.from("recurring_marks").delete().eq("id", mark.id); // let them try again
      throw new Error(error.message);
    }
    const { error: linkError } = await supabase.from("recurring_marks").update({ transaction_id: data.id }).eq("id", mark.id);
    if (linkError) throw new Error(linkError.message);
  }
  revalidateAll();
  redirect(`/pay?month=${ym}`);
}

/** Undo a D tick, and delete the expense it recorded. */
export async function untickRecurring(fd: FormData) {
  const markId = str(fd, "mark_id");
  const ym = str(fd, "month");
  const supabase = await createClient();
  const { data: mark } = await supabase.from("recurring_marks").select("transaction_id").eq("id", markId!).maybeSingle();
  await supabase.from("recurring_marks").delete().eq("id", markId!);
  if (mark?.transaction_id) await supabase.from("transactions").delete().eq("id", mark.transaction_id);
  revalidateAll();
  redirect(isYm(ym) ? `/pay?month=${ym}` : "/pay");
}

export async function saveRecurringItem(_: FormState, fd: FormData): Promise<FormState> {
  const id = str(fd, "id");
  const name = str(fd, "name");
  const amount = money(fd, "amount");
  const due = int(fd, "due_day");
  const end = str(fd, "end_month");
  if (!name) return { error: "Give it a name." };
  if (amount === null || Number.isNaN(amount) || amount <= 0) return { error: "Enter an amount above 0." };
  if (due !== null && (Number.isNaN(due) || due < 1 || due > 31)) return { error: "Due day must be 1–31." };
  if (end && !isYm(end)) return { error: "Last month must look like 2027-03." };
  const row = {
    name,
    amount,
    due_day: due,
    pay_from_account_id: str(fd, "pay_from_account_id"),
    end_month: end ? monthRange(end).start : null,
    active: fd.get("active") === "on",
    sort_order: int(fd, "sort_order") ?? 0,
    ...categoryOf(fd),
  };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("recurring_items").update(row).eq("id", id)
    : await supabase.from("recurring_items").insert(row);
  if (error) return { error: error.message };
  revalidateAll();
  redirect("/pay/items");
}

export async function deleteRecurringItem(fd: FormData) {
  const supabase = await createClient();
  await supabase.from("recurring_items").delete().eq("id", str(fd, "id")!);
  revalidateAll();
  redirect("/pay/items");
}

// ------------------------------------------------------------------ card statements

/** Pay a card bill: a transfer from a bank account into the card. */
export async function payStatement(fd: FormData) {
  const card = str(fd, "card_id");
  const from = str(fd, "from_account_id");
  const amount = money(fd, "amount");
  const date = str(fd, "date") ?? todayColombo();
  const back = str(fd, "back") ?? "/pay";
  if (!card || !from || !amount || Number.isNaN(amount) || amount <= 0 || card === from) return;
  const supabase = await createClient();
  const { error } = await supabase
    .from("transactions")
    .insert({ kind: "transfer", amount, date, from_account_id: from, to_account_id: card, note: str(fd, "note") ?? "Card bill" });
  if (error) throw new Error(error.message);
  revalidateAll();
  redirect(back);
}

/** Add a statement by hand (e.g. one from before the app), or correct an auto one. */
export async function saveStatement(_: FormState, fd: FormData): Promise<FormState> {
  const id = str(fd, "id");
  const account = str(fd, "account_id");
  const sd = str(fd, "statement_date");
  const due = str(fd, "due_date");
  const amount = money(fd, "statement_balance");
  if (!account) return { error: "Missing card." };
  if (!isDate(sd) || !isDate(due)) return { error: "Pick the statement date and the due date." };
  if (due < sd) return { error: "The due date must be after the statement date." };
  if (amount === null || Number.isNaN(amount) || amount < 0) return { error: "Enter the amount due (0 or more)." };
  const row = {
    account_id: account,
    statement_date: sd,
    period_start: addDays(dayIn(shiftMonth(sd.slice(0, 7), -1), Number(sd.slice(8))), 1),
    period_end: sd,
    statement_balance: amount,
    due_date: due,
    source: "edited" as const,
  };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("cc_statements").update(row).eq("id", id)
    : await supabase.from("cc_statements").upsert(row, { onConflict: "account_id,statement_date" });
  if (error) return { error: error.message };
  revalidateAll();
  redirect(`/accounts/${account}`);
}

export async function deleteStatement(fd: FormData) {
  const supabase = await createClient();
  await supabase.from("cc_statements").delete().eq("id", str(fd, "id")!);
  revalidateAll();
  redirect(`/accounts/${str(fd, "account_id")}`);
}

// ------------------------------------------------------------------ instalment plans

/**
 * Add or edit an instalment plan. With `purchase_txn_id`, this converts that
 * card purchase: the debt stays on the card as it is, and from then on each
 * month only counts (and bills) its instalment.
 */
export async function savePlan(_: FormState, fd: FormData): Promise<FormState> {
  const id = str(fd, "id");
  const card = str(fd, "card_account_id");
  const purchase = str(fd, "purchase_txn_id");
  const name = str(fd, "name");
  const total = money(fd, "total_price");
  const months = int(fd, "months");
  const rate = money(fd, "interest_rate") ?? 0;
  let monthly = money(fd, "monthly_amount");
  const first = str(fd, "first_billing_month");
  if (!card) return { error: "Missing card." };
  if (!name) return { error: "Give the plan a name." };
  if (total === null || Number.isNaN(total) || total <= 0) return { error: "Enter the total price." };
  if (months === null || Number.isNaN(months) || months < 1 || months > 120) return { error: "Enter the number of months (1–120)." };
  if (Number.isNaN(rate) || rate < 0 || rate > 100) return { error: "Interest must be between 0 and 100% a year." };
  if (!isYm(first)) return { error: "Pick the month of the first instalment." };
  if (monthly === null) monthly = monthlyWithInterest(total, months, rate);
  if (Number.isNaN(monthly) || monthly <= 0) return { error: "Monthly amount must be above 0." };
  if (rate > 0 && monthly * months < total) return { error: "With interest, the monthly amount × months can't be less than the price." };

  const supabase = await createClient();
  if (purchase && !id) {
    const { data: t } = await supabase.from("transactions").select("kind,from_account_id").eq("id", purchase).maybeSingle();
    if (!t || t.kind !== "expense" || t.from_account_id !== card) return { error: "Only a purchase made on this card can be converted." };
  }
  const row = {
    card_account_id: card,
    name,
    total_price: total,
    months,
    monthly_amount: monthly,
    first_billing_month: monthRange(first).start,
    interest_rate: rate,
    ...categoryOf(fd),
  };
  const { error } = id
    ? await supabase.from("instalment_plans").update(row).eq("id", id)
    : await supabase.from("instalment_plans").insert({ ...row, purchase_txn_id: purchase });
  if (error) return { error: error.code === "23505" ? "This purchase is already on an instalment plan." : error.message };
  revalidateAll();
  redirect(purchase ? `/transactions/${purchase}` : `/accounts/${card}#plans`);
}

/** Interest charges the app booked for a plan; they go when the plan goes. */
async function deletePlanCharges(supabase: Awaited<ReturnType<typeof createClient>>, planIds: string[]) {
  if (planIds.length) await supabase.from("transactions").delete().in("instalment_plan_id", planIds);
}

export async function deletePlan(fd: FormData) {
  const id = str(fd, "id")!;
  const supabase = await createClient();
  await deletePlanCharges(supabase, [id]);
  await supabase.from("instalment_plans").delete().eq("id", id);
  revalidateAll();
  const back = str(fd, "back");
  redirect(back?.startsWith("/") ? back : `/accounts/${str(fd, "card_account_id")}#plans`);
}

/**
 * Mark one instalment paid. Records a payment from a bank account into the card
 * (which also counts toward that card's bill), unless account is "none".
 */
export async function markInstalment(fd: FormData) {
  const planId = str(fd, "plan_id");
  const month = str(fd, "month"); // statement month, YYYY-MM
  const account = str(fd, "account_id");
  const amount = money(fd, "amount");
  const date = str(fd, "date") ?? todayColombo();
  const back = str(fd, "back");
  if (!planId || !isYm(month) || !account) return;
  const dest = back?.startsWith("/") ? back : "/pay";
  const supabase = await createClient();

  let plan: { name: string; card_account_id: string; months: number } | null = null;
  if (account !== "none") {
    if (!amount || Number.isNaN(amount) || amount <= 0) return;
    const { data } = await supabase.from("instalment_plans").select("name,card_account_id,months").eq("id", planId).maybeSingle();
    if (!data || data.card_account_id === account) return;
    plan = data;
  }

  // Claim the mark first (unique per plan and month) so a double tap can't pay twice.
  const { data: mark, error: claimError } = await supabase
    .from("instalment_marks")
    .insert({ plan_id: planId, month: monthRange(month).start, transaction_id: null })
    .select("id")
    .single();
  if (claimError) {
    if (claimError.code !== UNIQUE_VIOLATION) throw new Error(claimError.message);
    revalidateAll();
    redirect(dest);
  }

  if (plan) {
    const no = int(fd, "no");
    const { data, error } = await supabase
      .from("transactions")
      .insert({
        kind: "transfer",
        amount,
        date,
        from_account_id: account,
        to_account_id: plan.card_account_id,
        note: `${plan.name} instalment (${no}/${plan.months})`,
      })
      .select("id")
      .single();
    if (error) {
      await supabase.from("instalment_marks").delete().eq("id", mark.id); // let them try again
      throw new Error(error.message);
    }
    const { error: linkError } = await supabase.from("instalment_marks").update({ transaction_id: data.id }).eq("id", mark.id);
    if (linkError) throw new Error(linkError.message);
  }
  revalidateAll();
  redirect(dest);
}

/** Undo an instalment tick, and delete the payment it recorded. */
export async function unmarkInstalment(fd: FormData) {
  const markId = str(fd, "mark_id");
  const back = str(fd, "back");
  const supabase = await createClient();
  const { data: mark } = await supabase.from("instalment_marks").select("transaction_id").eq("id", markId!).maybeSingle();
  await supabase.from("instalment_marks").delete().eq("id", markId!);
  if (mark?.transaction_id) await supabase.from("transactions").delete().eq("id", mark.transaction_id);
  revalidateAll();
  redirect(back?.startsWith("/") ? back : "/pay");
}

// ------------------------------------------------------------------ money owed to me

export async function saveReceivable(_: FormState, fd: FormData): Promise<FormState> {
  const id = str(fd, "id");
  const who = str(fd, "who");
  const amount = money(fd, "amount");
  const status = str(fd, "status");
  const expected = str(fd, "expected_date");
  if (!who) return { error: "Who owes you?" };
  if (amount === null || Number.isNaN(amount) || amount <= 0) return { error: "Enter an amount above 0." };
  if (status && !["waiting", "quoted", "partly_paid", "paid"].includes(status)) return { error: "Unknown status." };
  const row = {
    who,
    description: str(fd, "description"),
    amount,
    status: status ?? "waiting",
    expected_date: isDate(expected) ? expected : null,
  };
  const supabase = await createClient();
  const res = id
    ? await supabase.from("receivables").update(row).eq("id", id).select("id").single()
    : await supabase.from("receivables").insert(row).select("id").single();
  if (res.error) return { error: res.error.message };
  revalidateAll();
  redirect(`/owed/${res.data.id}`);
}

export async function deleteReceivable(fd: FormData) {
  const supabase = await createClient();
  await supabase.from("receivables").delete().eq("id", str(fd, "id")!);
  revalidateAll();
  redirect("/owed");
}

/** Record money received against something owed to me (an income transaction). */
export async function receivePayment(_: FormState, fd: FormData): Promise<FormState> {
  const id = str(fd, "receivable_id");
  const to = str(fd, "to_account_id");
  const amount = money(fd, "amount");
  const date = str(fd, "date");
  if (!id) return { error: "Missing item." };
  if (!to) return { error: "Pick the account the money went into." };
  if (amount === null || Number.isNaN(amount) || amount <= 0) return { error: "Enter an amount above 0." };
  if (!isDate(date)) return { error: "Pick a date." };
  const supabase = await createClient();
  const { data: r } = await supabase.from("receivables").select("who,description,amount").eq("id", id).maybeSingle();
  if (!r) return { error: "Item not found." };

  const { error } = await supabase.from("transactions").insert({
    kind: "income",
    amount,
    date,
    to_account_id: to,
    receivable_id: id,
    note: r.description ? `${r.who} — ${r.description}` : r.who,
  });
  if (error) return { error: error.message };

  const { data: got } = await supabase.from("transactions").select("amount").eq("receivable_id", id);
  const received = (got ?? []).reduce((s, t) => s + Number(t.amount), 0);
  await supabase
    .from("receivables")
    .update({ status: received >= Number(r.amount) - 0.005 ? "paid" : "partly_paid" })
    .eq("id", id);
  revalidateAll();
  redirect(`/owed/${id}`);
}

// ------------------------------------------------------------------ reconcile

/**
 * Compare what the bank says with what the app works out. Any difference is
 * booked as an adjustment so the balance matches again.
 */
export async function reconcile(_: FormState, fd: FormData): Promise<FormState> {
  const id = str(fd, "account_id");
  const actualIn = money(fd, "actual_balance");
  const available = money(fd, "available_credit");
  if (!id) return { error: "Missing account." };
  const supabase = await createClient();
  const { data: acc } = await supabase.from("account_balances").select("balance,credit_limit,type").eq("id", id).maybeSingle();
  if (!acc) return { error: "Account not found." };

  let actual = actualIn;
  if (acc.type === "credit_card" && available !== null) {
    if (Number.isNaN(available)) return { error: "Available credit must be a number." };
    if (acc.credit_limit === null) return { error: "Set the card's limit first, or enter the balance instead." };
    actual = round2(-(Number(acc.credit_limit) - available));
  }
  if (actual === null || Number.isNaN(actual)) return { error: "Enter the balance your bank shows." };

  const computed = round2(Number(acc.balance));
  const diff = round2(actual - computed);
  let adjustmentId: string | null = null;
  if (Math.abs(diff) >= 0.01) {
    const { data, error } = await supabase
      .from("transactions")
      .insert({
        kind: "adjustment",
        amount: Math.abs(diff),
        date: todayColombo(),
        from_account_id: diff < 0 ? id : null,
        to_account_id: diff > 0 ? id : null,
        note: "Reconcile",
      })
      .select("id")
      .single();
    if (error) return { error: error.message };
    adjustmentId = data.id;
  }
  const { error } = await supabase
    .from("reconciliations")
    .insert({ account_id: id, actual_balance: actual, computed_balance: computed, adjustment_txn_id: adjustmentId });
  if (error) return { error: error.message };
  revalidateAll();
  redirect(`/accounts/${id}?reconciled=1`);
}

// ------------------------------------------------------------------ push notifications

export async function savePushSubscription(sub: PushSub): Promise<{ error?: string }> {
  if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) return { error: "Bad subscription." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("push_subscriptions")
    .upsert({ endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth }, { onConflict: "endpoint" });
  return error ? { error: error.message } : {};
}

export async function removePushSubscription(endpoint: string): Promise<void> {
  const supabase = await createClient();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
}

export async function sendTestPush(): Promise<{ error?: string; sent?: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("push_subscriptions").select("endpoint,p256dh,auth");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "No device is subscribed yet." };
  try {
    const { sent, gone } = await sendToSubscriptions(data, { title: "My Expenses", body: "Notifications are working.", url: "/" });
    if (gone.length) await supabase.from("push_subscriptions").delete().in("endpoint", gone);
    return { sent };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Sending failed." };
  }
}

// ------------------------------------------------------------------ categories

export async function saveCategory(_: FormState, fd: FormData): Promise<FormState> {
  const id = str(fd, "id");
  const refuse = (error: string) => ({ error, values: typed(fd) });
  const name = str(fd, "name");
  const icon = str(fd, "icon") ?? "tag";
  const color = str(fd, "color") ?? "gray";
  const budget = money(fd, "budget");
  if (!name) return refuse("Give the category a name.");
  if (!Object.hasOwn(CATEGORY_ICONS, icon) || !Object.hasOwn(CATEGORY_COLORS, color)) return refuse("Pick an icon and a colour.");
  if (budget !== null && (Number.isNaN(budget) || budget <= 0)) return refuse("The budget must be above 0, or empty for none.");
  const row = { name, icon, color, budget, hidden: fd.get("shown") !== "on", sort_order: int(fd, "sort_order") || 0 };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("categories").update(row).eq("id", id)
    : await supabase.from("categories").insert(row);
  if (error) return refuse(error.code === UNIQUE_VIOLATION ? "You already have a category with that name." : error.message);
  revalidateAll();
  redirect("/categories");
}

// ------------------------------------------------------------------ savings goals

export async function saveGoal(_: FormState, fd: FormData): Promise<FormState> {
  const id = str(fd, "id");
  const refuse = (error: string) => ({ error, values: typed(fd) });
  const name = str(fd, "name");
  const account = str(fd, "account_id");
  const target = money(fd, "target_amount");
  const date = str(fd, "target_date");
  if (!name) return refuse("Give the goal a name.");
  if (target === null || Number.isNaN(target) || target <= 0) return refuse("Enter a target above 0.");
  if (!account) return refuse("Pick the account that holds the money.");
  if (date && !isDate(date)) return refuse("Pick a valid date.");

  const supabase = await createClient();
  const [{ data: acc }, { data: old }] = await Promise.all([
    supabase.from("account_balances").select("type,balance").eq("id", account).maybeSingle(),
    supabase.from("goals").select("account_id,target_date").eq("id", id ?? NO_ID).maybeSingle(),
  ]);
  if (!acc || isDebtType(acc.type)) return refuse("Pick a bank, cash, savings or fixed deposit account.");
  const today = todayColombo();
  if (date && date <= today && date !== old?.target_date) return refuse("The date must be in the future.");

  // A new goal, or one moved to another account, starts from what that account holds today.
  const fresh = old?.account_id !== account;
  const row = {
    name,
    account_id: account,
    target_amount: target,
    target_date: date,
    ...(fresh ? { start_date: today, start_amount: Math.max(0, Number(acc.balance)) } : {}),
  };
  const { error } = id ? await supabase.from("goals").update(row).eq("id", id) : await supabase.from("goals").insert(row);
  if (error) return refuse(error.code === UNIQUE_VIOLATION ? "That account already has a goal. Pick another one." : error.message);
  revalidateAll();
  redirect("/goals");
}

export async function deleteGoal(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("goals").delete().eq("id", str(fd, "id")!);
  if (error) throw new Error(error.message);
  revalidateAll();
  redirect("/goals");
}
