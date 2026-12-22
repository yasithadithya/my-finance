import Link from "next/link";
import { lkr } from "@/lib/format";
import type { GoalView } from "@/lib/goals";
import { RowChevron } from "@/components/Icons";

const CHIP: Record<GoalView["status"], { text: string; cls: string } | null> = {
  reached: { text: "Reached", cls: "bg-in/14 text-in" },
  on_track: { text: "On track", cls: "bg-in/14 text-in" },
  behind: { text: "Behind", cls: "bg-warn/16 text-warn" },
  late: { text: "Late", cls: "bg-out/14 text-out" },
  no_date: null,
};

/** What to do next about a goal, in one line. */
export function paceLine(g: GoalView): string {
  switch (g.status) {
    case "reached": return "";
    case "no_date": return `${lkr(g.left)} to go`;
    case "late": return `${lkr(g.left)} short`;
    default: return `${lkr(g.monthly)} a month`;
  }
}

export function GoalChip({ status }: { status: GoalView["status"] }) {
  const chip = CHIP[status];
  return chip && <span className={`chip ${chip.cls}`}>{chip.text}</span>;
}

export default function GoalRow({ g }: { g: GoalView }) {
  return (
    <li>
      <Link href={`/goals/${g.goal.id}`} className="block px-4 py-3.5">
        <span className="flex items-center gap-3">
          <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-semibold">{g.goal.name}</span>
          <GoalChip status={g.status} />
          <RowChevron />
        </span>
        <span className="num mt-1 flex justify-between gap-3 text-[0.8125rem] text-muted">
          <span>{lkr(g.saved)} of {lkr(g.goal.target_amount)}</span>
          <span>{g.pct}%</span>
        </span>
        <span className="meter mt-2 block"><span className="bg-in" style={{ width: `${g.pct}%` }} /></span>
        {paceLine(g) && <span className="num mt-2 block text-[0.8125rem] text-muted">{paceLine(g)}</span>}
      </Link>
    </li>
  );
}
