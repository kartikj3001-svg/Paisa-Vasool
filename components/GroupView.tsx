"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { addMemberAction } from "@/app/actions";
import { formatPaise } from "@/lib/money";
import type { Debt, Expense, GroupDetail } from "@/lib/types";

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function formatExpenseDate(iso: string): string {
  return dateFormatter.format(new Date(iso));
}

function groupExpensesByDate(
  expenses: Expense[],
): Array<{ dateLabel: string; items: Expense[] }> {
  const buckets = new Map<string, Expense[]>();
  for (const expense of expenses) {
    const label = formatExpenseDate(expense.createdAt);
    const list = buckets.get(label);
    if (list) {
      list.push(expense);
    } else {
      buckets.set(label, [expense]);
    }
  }
  return Array.from(buckets.entries()).map(([dateLabel, items]) => ({
    dateLabel,
    items,
  }));
}

function getExpenseImpact(
  expense: Expense,
  currentUserId: string,
): {
  label: string;
  amountPaise: number;
  tone: "owed" | "owe" | "neutral";
} {
  const myShare = expense.sharesPaise[currentUserId] ?? 0;

  if (expense.paidById === currentUserId) {
    const owedToMe = expense.amountPaise - myShare;
    if (owedToMe > 0) {
      return { label: "you are owed", amountPaise: owedToMe, tone: "owed" };
    }
    return { label: "settled", amountPaise: 0, tone: "neutral" };
  }

  if (myShare > 0) {
    return { label: "you owe", amountPaise: myShare, tone: "owe" };
  }

  return { label: "not involved", amountPaise: 0, tone: "neutral" };
}

export function GroupView({ group }: { group: GroupDetail | null }) {
  const router = useRouter();
  const [mobileTab, setMobileTab] = useState<"expenses" | "balances">(
    "expenses",
  );

  const [showAddMember, setShowAddMember] = useState(false);
  const [memberName, setMemberName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberError, setMemberError] = useState<string | null>(null);
  const [submittingMember, setSubmittingMember] = useState(false);

  const [pendingActionNote, setPendingActionNote] = useState<string | null>(
    null,
  );

  const groupedExpenses = useMemo(
    () => (group ? groupExpensesByDate(group.expenses) : []),
    [group],
  );

  if (!group) {
    return (
      <div className="px-4 py-12 md:px-10">
        <h1 className="font-heading text-3xl text-[#171712]">
          Group not found
        </h1>
        <p className="mt-2 text-sm text-[#666358]">
          This group does not exist or you are not a member.
        </p>
        <Link
          href="/"
          className="mt-5 inline-block rounded-[6px] bg-[#2F4BE0] px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#243BB8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4BE0]"
        >
          Back to home
        </Link>
      </div>
    );
  }

  const currentUserId = group.currentUserId;
  const memberNames = new Map(group.members.map((m) => [m.id, m.name]));

  async function handleAddMember(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!group) return;

    const trimmedName = memberName.trim();
    const trimmedEmail = memberEmail.trim();

    if (!trimmedName) {
      setMemberError("Enter a member name.");
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setMemberError("Enter a valid email address.");
      return;
    }

    setSubmittingMember(true);
    setMemberError(null);
    try {
      await addMemberAction(group.id, {
        name: trimmedName,
        email: trimmedEmail,
      });
      setMemberName("");
      setMemberEmail("");
      setShowAddMember(false);
      router.refresh();
    } catch (err) {
      setMemberError(
        err instanceof Error ? err.message : "Could not add member.",
      );
    } finally {
      setSubmittingMember(false);
    }
  }

  return (
    <div className="pb-24 md:pb-10">
      {/* Group Header: Name, Net Balance, Members */}
      <header className="border-b border-[#DCD7CC] px-4 py-6 md:px-10 md:py-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-heading text-4xl leading-none tracking-tight text-[#171712] md:text-5xl">
              {group.name}
            </h1>
            <div className="mt-3 flex flex-wrap items-baseline gap-x-2 text-sm">
              {group.myBalancePaise > 0 && (
                <>
                  <span className="font-medium text-[#155E34]">
                    you are owed
                  </span>
                  <span className="tabular-money font-semibold text-[#155E34]">
                    {formatPaise(group.myBalancePaise)}
                  </span>
                </>
              )}
              {group.myBalancePaise < 0 && (
                <>
                  <span className="font-medium text-[#A62C22]">you owe</span>
                  <span className="tabular-money font-semibold text-[#A62C22]">
                    {formatPaise(group.myBalancePaise)}
                  </span>
                </>
              )}
              {group.myBalancePaise === 0 && (
                <span className="text-[#666358]">settled up</span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              setPendingActionNote(
                "Add expense panel will be wired in the next step.",
              )
            }
            className="hidden rounded-[6px] bg-[#2F4BE0] px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#243BB8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4BE0] md:inline-flex"
          >
            Add expense
          </button>
        </div>

        {/* Members row */}
        <div className="mt-6 border-t border-[#DCD7CC] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
              <span className="text-[11px] font-medium uppercase tracking-widest text-[#666358]">
                Members ({group.members.length})
              </span>
              <span className="text-[#171712]">
                {group.members
                  .map((m) => (m.isMe ? `${m.name} (you)` : m.name))
                  .join(" · ")}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowAddMember((prev) => !prev);
                setMemberError(null);
              }}
              className="text-xs font-medium text-[#2F4BE0] transition-colors duration-150 hover:text-[#243BB8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4BE0]"
            >
              {showAddMember ? "Cancel" : "Add member"}
            </button>
          </div>

          {showAddMember && (
            <form
              onSubmit={handleAddMember}
              noValidate
              className="mt-3 space-y-2"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={memberName}
                  onChange={(e) => {
                    setMemberName(e.target.value);
                    if (memberError) setMemberError(null);
                  }}
                  placeholder="Name"
                  aria-label="Member name"
                  autoFocus
                  className="block w-full rounded-[6px] border border-[#DCD7CC] bg-[#FAF8F4] px-3 py-1.5 text-sm text-[#171712] placeholder:text-[#8E8A7E] transition-colors duration-150 focus:border-[#2F4BE0] focus:outline-none sm:max-w-[180px]"
                />
                <input
                  type="email"
                  value={memberEmail}
                  onChange={(e) => {
                    setMemberEmail(e.target.value);
                    if (memberError) setMemberError(null);
                  }}
                  placeholder="Email address"
                  aria-label="Member email"
                  className="block w-full rounded-[6px] border border-[#DCD7CC] bg-[#FAF8F4] px-3 py-1.5 text-sm text-[#171712] placeholder:text-[#8E8A7E] transition-colors duration-150 focus:border-[#2F4BE0] focus:outline-none sm:max-w-[240px]"
                />
                <button
                  type="submit"
                  disabled={submittingMember}
                  className="rounded-[6px] bg-[#2F4BE0] px-4 py-1.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#243BB8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4BE0] disabled:opacity-50"
                >
                  {submittingMember ? "Adding..." : "Add"}
                </button>
              </div>
              {memberError && (
                <p className="text-xs text-[#A62C22]" role="alert">
                  {memberError}
                </p>
              )}
            </form>
          )}
        </div>

        {pendingActionNote && (
          <p className="mt-4 border-l-2 border-[#2F4BE0] pl-3 text-xs text-[#666358]">
            {pendingActionNote}
          </p>
        )}
      </header>

      {/* Mobile Tabs: Expenses | Balances */}
      <div
        className="flex border-b border-[#DCD7CC] px-4 lg:hidden"
        role="tablist"
        aria-label="Group view"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === "expenses"}
          onClick={() => setMobileTab("expenses")}
          className={`-mb-px mr-6 border-b-2 px-1 py-3 text-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4BE0] ${
            mobileTab === "expenses"
              ? "border-[#2F4BE0] font-medium text-[#2F4BE0]"
              : "border-transparent text-[#666358] hover:text-[#171712]"
          }`}
        >
          Expenses
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === "balances"}
          onClick={() => setMobileTab("balances")}
          className={`-mb-px border-b-2 px-1 py-3 text-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4BE0] ${
            mobileTab === "balances"
              ? "border-[#2F4BE0] font-medium text-[#2F4BE0]"
              : "border-transparent text-[#666358] hover:text-[#171712]"
          }`}
        >
          Balances
        </button>
      </div>

      {/* Main Split: Expenses (left) + Balances side column (right on lg+) */}
      <div className="lg:grid lg:grid-cols-[1fr_340px]">
        {/* Expenses Column */}
        <section
          className={`px-4 py-6 md:px-10 md:py-8 ${
            mobileTab === "expenses" ? "block" : "hidden lg:block"
          }`}
        >
          <div className="flex items-baseline justify-between">
            <h2 className="font-heading text-2xl text-[#171712]">Expenses</h2>
            <span className="text-xs text-[#666358]">
              {group.expenses.length}{" "}
              {group.expenses.length === 1 ? "entry" : "entries"}
            </span>
          </div>

          {groupedExpenses.length === 0 ? (
            <div className="mt-8 border-t border-[#DCD7CC] pt-8">
              <p className="text-sm font-medium text-[#171712]">
                No expenses recorded
              </p>
              <p className="mt-1 text-xs text-[#666358]">
                Add an expense to start tracking balances in this group.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-8">
              {groupedExpenses.map(({ dateLabel, items }) => (
                <div key={dateLabel}>
                  <h3 className="text-[11px] font-medium uppercase tracking-widest text-[#666358]">
                    {dateLabel}
                  </h3>
                  <ul className="mt-2 divide-y divide-[#DCD7CC] border-y border-[#DCD7CC]">
                    {items.map((expense) => {
                      const payerName =
                        expense.paidById === currentUserId
                          ? "You"
                          : (memberNames.get(expense.paidById) ?? "Unknown");
                      const impact = getExpenseImpact(expense, currentUserId);

                      return (
                        <li
                          key={expense.id}
                          className="flex items-baseline justify-between gap-4 py-3.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#171712]">
                              {expense.description}
                            </p>
                            <p className="mt-0.5 text-xs text-[#666358]">
                              {payerName} paid{" "}
                              <span className="tabular-money">
                                {formatPaise(expense.amountPaise)}
                              </span>{" "}
                              · Split {expense.splitBetweenIds.length} ways
                            </p>
                          </div>

                          <div className="shrink-0 text-right">
                            {impact.tone === "owed" && (
                              <>
                                <p className="text-[11px] font-medium text-[#155E34]">
                                  {impact.label}
                                </p>
                                <p className="tabular-money text-sm font-semibold text-[#155E34]">
                                  {formatPaise(impact.amountPaise)}
                                </p>
                              </>
                            )}
                            {impact.tone === "owe" && (
                              <>
                                <p className="text-[11px] font-medium text-[#A62C22]">
                                  {impact.label}
                                </p>
                                <p className="tabular-money text-sm font-semibold text-[#A62C22]">
                                  {formatPaise(impact.amountPaise)}
                                </p>
                              </>
                            )}
                            {impact.tone === "neutral" && (
                              <p className="text-xs text-[#666358]">
                                {impact.label}
                              </p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Balances Side Column */}
        <aside
          className={`border-[#DCD7CC] px-4 py-6 md:px-10 md:py-8 lg:border-l lg:px-8 ${
            mobileTab === "balances" ? "block" : "hidden lg:block"
          }`}
        >
          <h2 className="font-heading text-2xl text-[#171712]">Balances</h2>

          {group.debts.length === 0 ? (
            <div className="mt-6 border-t border-[#DCD7CC] pt-6">
              <p className="text-sm font-medium text-[#171712]">
                All settled up
              </p>
              <p className="mt-1 text-xs text-[#666358]">
                No outstanding balances in this group.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-[#DCD7CC] border-y border-[#DCD7CC]">
              {group.debts.map((debt: Debt) => {
                const iOwe = debt.fromId === currentUserId;
                const owedToMe = debt.toId === currentUserId;

                const label = iOwe
                  ? `You owe ${debt.toName}`
                  : owedToMe
                    ? `${debt.fromName} owes you`
                    : `${debt.fromName} owes ${debt.toName}`;

                const toneClass = iOwe
                  ? "text-[#A62C22]"
                  : owedToMe
                    ? "text-[#155E34]"
                    : "text-[#171712]";

                return (
                  <li
                    key={`${debt.fromId}->${debt.toId}`}
                    className="flex items-center justify-between gap-3 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#171712]">
                        {label}
                      </p>
                      {iOwe && (
                        <p className="text-[11px] font-medium text-[#A62C22]">
                          you owe
                        </p>
                      )}
                      {owedToMe && (
                        <p className="text-[11px] font-medium text-[#155E34]">
                          you are owed
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span
                        className={`tabular-money text-sm font-semibold ${toneClass}`}
                      >
                        {formatPaise(debt.amountPaise)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingActionNote(
                            "Settle up confirmation will be wired in the next step.",
                          )
                        }
                        className="rounded-[6px] bg-[#2F4BE0] px-2.5 py-1 text-xs font-medium text-white transition-colors duration-150 hover:bg-[#243BB8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4BE0]"
                      >
                        Settle up
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {group.settlements.length > 0 && (
            <div className="mt-8">
              <h3 className="text-[11px] font-medium uppercase tracking-widest text-[#666358]">
                Recorded repayments
              </h3>
              <ul className="mt-2 divide-y divide-[#DCD7CC] border-y border-[#DCD7CC]">
                {group.settlements.map((s) => {
                  const fromName =
                    s.fromId === currentUserId
                      ? "You"
                      : (memberNames.get(s.fromId) ?? "Unknown");
                  const toName =
                    s.toId === currentUserId
                      ? "you"
                      : (memberNames.get(s.toId) ?? "Unknown");
                  return (
                    <li
                      key={s.id}
                      className="flex items-baseline justify-between py-2.5 text-xs"
                    >
                      <span className="text-[#666358]">
                        {fromName} paid {toName}
                      </span>
                      <span className="tabular-money font-medium text-[#171712]">
                        {formatPaise(s.amountPaise)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </aside>
      </div>

      {/* Mobile Fixed Bottom Action */}
      <div className="fixed inset-x-0 bottom-0 border-t border-[#DCD7CC] bg-[#F4F1EA] px-4 py-3 md:hidden">
        <button
          type="button"
          onClick={() =>
            setPendingActionNote(
              "Add expense bottom sheet will be wired in the next step.",
            )
          }
          className="w-full rounded-[6px] bg-[#2F4BE0] px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#243BB8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4BE0]"
        >
          Add expense
        </button>
      </div>
    </div>
  );
}
