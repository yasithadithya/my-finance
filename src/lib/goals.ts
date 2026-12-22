import { isMissingTable, type DB } from "@/lib/data";
import { daysBetween, monthsBetween, round2 } from "@/lib/format";
import type { Account, Goal } from "@/lib/types";

const toGoal = (g: Record<string, unknown>): Goal => ({
  ...(g as unknown as Goal),
  target_amount: Number(g.target_amount),
  start_amount: Number(g.start_amount),
});

/** All savings goals, soonest first, or null until migration 0005 is run. */
export async function loadGoals(supabase: DB): Promise<Goal[] | null> {
  const { data, error } = await supabase.from("goals").select("*").order("target_date", { nullsFirst: false }).order("created_at");
  if (error) {
    if (isMissingTable(error)) return null;
    throw new Error(error.message);
  }
  return (data ?? []).map(toGoal);
}

export interface GoalView {
  goal: Goal;
  account: Account;
  saved: number;
  left: number;
  pct: number; // 0–100, rounded down so 100 means reached
  status: "reached" | "no_date" | "on_track" | "behind" | "late";
  /** What to put in each month to make the date (null without a date, or once reached or late). */
  monthly: number | null;
  /** How far below the steady pace the account is (only when "behind"). */
  behindBy: number;
}

/** Progress and pace: a straight line from where the account stood when the goal began to the target on its date. */
export function viewGoal(goal: Goal, account: Account, today: string): GoalView {
  const saved = Math.max(0, account.balance ?? 0);
  const left = Math.max(0, round2(goal.target_amount - saved));
  const pct = Math.min(100, Math.floor((saved / goal.target_amount) * 100));
  const base = { goal, account, saved, left, pct, monthly: null, behindBy: 0 };
  if (left <= 0) return { ...base, status: "reached" };
  if (!goal.target_date) return { ...base, status: "no_date" };
  if (goal.target_date < today) return { ...base, status: "late" };

  const months = Math.max(1, monthsBetween(today.slice(0, 7), goal.target_date.slice(0, 7)));
  const monthly = round2(left / months);
  const span = daysBetween(goal.start_date, goal.target_date);
  const done = span > 0 ? Math.min(1, Math.max(0, daysBetween(goal.start_date, today) / span)) : 1;
  const expected = goal.start_amount + (goal.target_amount - goal.start_amount) * done;
  const behindBy = Math.max(0, round2(expected - saved));
  return behindBy > 0 ? { ...base, status: "behind", monthly, behindBy } : { ...base, status: "on_track", monthly };
}

export function viewGoals(goals: Goal[], accounts: Account[], today: string): GoalView[] {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  return goals.flatMap((g) => {
    const account = byId.get(g.account_id);
    return account ? [viewGoal(g, account, today)] : [];
  });
}
