"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { createGroupAction } from "@/app/actions";
import { formatPaise } from "@/lib/money";
import type { GroupSummary } from "@/lib/types";

interface AppShellProps {
  groups: GroupSummary[];
  children: React.ReactNode;
}

export function AppShell({ groups, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [showCreate, setShowCreate] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleCreateGroup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = groupName.trim();
    if (!trimmed) {
      setError("Enter a group name.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await createGroupAction({ name: trimmed });
      setGroupName("");
      setShowCreate(false);
      router.push(`/groups/${created.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create group.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#F4F1EA] text-[#171712] md:grid md:grid-cols-[260px_1fr]">
      {/* Desktop Sidebar */}
      <aside className="hidden border-r border-[#DCD7CC] md:flex md:min-h-screen md:flex-col md:justify-between">
        <div className="px-6 py-7">
          <Link
            href="/"
            className="font-heading text-2xl tracking-tight text-[#171712] transition-colors duration-150 hover:text-[#2F4BE0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4BE0]"
          >
            Ledger
          </Link>

          <nav className="mt-8 space-y-6" aria-label="Primary">
            <div>
              <Link
                href="/"
                className={`block py-1.5 text-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4BE0] ${
                  pathname === "/"
                    ? "font-medium text-[#2F4BE0]"
                    : "text-[#666358] hover:text-[#171712]"
                }`}
              >
                Home
              </Link>
            </div>

            <div className="border-t border-[#DCD7CC] pt-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-widest text-[#666358]">
                  Groups
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreate((prev) => !prev);
                    setError(null);
                  }}
                  className="text-xs font-medium text-[#2F4BE0] transition-colors duration-150 hover:text-[#243BB8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4BE0]"
                >
                  {showCreate ? "Cancel" : "New"}
                </button>
              </div>

              {showCreate && (
                <form
                  onSubmit={handleCreateGroup}
                  noValidate
                  className="mt-3 space-y-2 border-b border-[#DCD7CC] pb-4"
                >
                  <input
                    type="text"
                    value={groupName}
                    onChange={(e) => {
                      setGroupName(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Group name"
                    aria-label="Group name"
                    autoFocus
                    className="block w-full rounded-[6px] border border-[#DCD7CC] bg-[#FAF8F4] px-2.5 py-1.5 text-sm text-[#171712] placeholder:text-[#8E8A7E] transition-colors duration-150 focus:border-[#2F4BE0] focus:outline-none"
                  />
                  {error && (
                    <p className="text-xs text-[#A62C22]" role="alert">
                      {error}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-[6px] bg-[#2F4BE0] px-3 py-1.5 text-xs font-medium text-white transition-colors duration-150 hover:bg-[#243BB8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4BE0] disabled:opacity-50"
                  >
                    {submitting ? "Creating..." : "Create group"}
                  </button>
                </form>
              )}

              {groups.length === 0 ? (
                <p className="mt-3 text-xs text-[#666358]">No groups yet.</p>
              ) : (
                <ul className="mt-3 space-y-1">
                  {groups.map((group) => {
                    const isActive = pathname === `/groups/${group.id}`;
                    return (
                      <li key={group.id}>
                        <Link
                          href={`/groups/${group.id}`}
                          className={`flex items-baseline justify-between gap-2 py-1.5 text-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4BE0] ${
                            isActive
                              ? "font-medium text-[#2F4BE0]"
                              : "text-[#171712] hover:text-[#2F4BE0]"
                          }`}
                        >
                          <span className="truncate">{group.name}</span>
                          <span
                            className={`tabular-money shrink-0 text-xs ${
                              group.myBalancePaise > 0
                                ? "text-[#155E34]"
                                : group.myBalancePaise < 0
                                  ? "text-[#A62C22]"
                                  : "text-[#666358]"
                            }`}
                          >
                            {group.myBalancePaise === 0
                              ? "—"
                              : formatPaise(group.myBalancePaise)}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </nav>
        </div>

        <div className="border-t border-[#DCD7CC] px-6 py-4 text-xs text-[#666358]">
          kartik@example.com
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="flex min-h-screen min-w-0 flex-col">
        <header className="flex items-center justify-between border-b border-[#DCD7CC] px-4 py-3.5 md:hidden">
          <Link
            href="/"
            className="font-heading text-2xl tracking-tight text-[#171712]"
          >
            Ledger
          </Link>
          <nav className="flex items-center gap-5 text-sm" aria-label="Mobile">
            <Link
              href="/"
              className={`transition-colors duration-150 ${
                pathname === "/"
                  ? "font-medium text-[#2F4BE0]"
                  : "text-[#666358] hover:text-[#171712]"
              }`}
            >
              Home
            </Link>
            <Link
              href="/groups"
              className={`transition-colors duration-150 ${
                pathname.startsWith("/groups")
                  ? "font-medium text-[#2F4BE0]"
                  : "text-[#666358] hover:text-[#171712]"
              }`}
            >
              Groups
            </Link>
          </nav>
        </header>

        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
