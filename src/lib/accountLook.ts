import { ICONS } from "@/components/Icons";
import type { SelectOption } from "@/components/Select";
import { lkr } from "@/lib/format";
import type { Account, AccountType } from "@/lib/types";

/** Icon and tint for each kind of account. */
export const TYPE_LOOK: Record<AccountType, { icon: string; cls: string }> = {
  bank: { icon: ICONS.bank, cls: "bg-[#1f7ae0] text-white" },
  cash: { icon: ICONS.cash, cls: "bg-green text-white" },
  savings: { icon: ICONS.piggy, cls: "bg-[#e0528f] text-white" },
  fd: { icon: ICONS.lock, cls: "bg-teal text-white" },
  credit_card: { icon: ICONS.card, cls: "bg-orange text-white" },
  loan: { icon: ICONS.loan, cls: "bg-out text-white" },
};

/** Accounts as dropdown options, with their balance if asked for. */
export const accountOptions = (list: Pick<Account, "id" | "name" | "type" | "balance">[], { balance = false, group }: { balance?: boolean; group?: string } = {}): SelectOption[] =>
  list.map((a) => ({ value: a.id, label: a.name, ...TYPE_LOOK[a.type], detail: balance ? lkr(a.balance) : undefined, group }));
