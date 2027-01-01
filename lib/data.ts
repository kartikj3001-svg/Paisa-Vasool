import "server-only";
import { getPool } from "./db";
import { splitEquallyPaise } from "./money";
import type {
  Debt,
  Expense,
  Group,
  GroupDetail,
  GroupSummary,
  Member,
  Settlement,
} from "./types";

const ME_EMAIL = "kartik@example.com";

function parsePositiveIntId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

async function getCurrentUser(): Promise<{
  id: number;
  name: string;
  email: string;
}> {
  const pool = getPool();
  const res = await pool.query<{ id: number; name: string; email: string }>(
    `SELECT id, name, email FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
    [ME_EMAIL],
  );
  if (res.rows.length === 0) {
    throw new Error(`Current user (${ME_EMAIL}) not found in users table.`);
  }
  return res.rows[0];
}

async function assertGroupMember(
  groupId: number,
  userId: number,
): Promise<boolean> {
  const pool = getPool();
  const res = await pool.query(
    `SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2`,
    [groupId, userId],
  );
  return res.rows.length > 0;
}

function computeNetBalances(group: Group): Record<string, number> {
  const net: Record<string, number> = {};
  for (const member of group.members) {
    net[member.id] = 0;
  }

  for (const expense of group.expenses) {
    net[expense.paidById] = (net[expense.paidById] ?? 0) + expense.amountPaise;
    for (const [memberId, share] of Object.entries(expense.sharesPaise)) {
      net[memberId] = (net[memberId] ?? 0) - share;
    }
  }

  for (const settlement of group.settlements) {
    net[settlement.fromId] =
      (net[settlement.fromId] ?? 0) + settlement.amountPaise;
    net[settlement.toId] = (net[settlement.toId] ?? 0) - settlement.amountPaise;
  }

  return net;
}

function simplifyDebts(group: Group, net: Record<string, number>): Debt[] {
  const memberNames = new Map(group.members.map((m) => [m.id, m.name]));
  const debtors: Array<{ id: string; amount: number }> = [];
  const creditors: Array<{ id: string; amount: number }> = [];

  for (const member of group.members) {
    const balance = net[member.id] ?? 0;
    if (balance < 0) {
      debtors.push({ id: member.id, amount: -balance });
    } else if (balance > 0) {
      creditors.push({ id: member.id, amount: balance });
    }
  }

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const debts: Debt[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const settled = Math.min(debtor.amount, creditor.amount);

    if (settled > 0) {
      debts.push({
        fromId: debtor.id,
        fromName: memberNames.get(debtor.id) ?? "Unknown",
        toId: creditor.id,
        toName: memberNames.get(creditor.id) ?? "Unknown",
        amountPaise: settled,
      });
    }

    debtor.amount -= settled;
    creditor.amount -= settled;

    if (debtor.amount === 0) i += 1;
    if (creditor.amount === 0) j += 1;
  }

  return debts;
}

export async function getGroups(): Promise<GroupSummary[]> {
  const pool = getPool();
  const me = await getCurrentUser();

  const res = await pool.query<{
    id: number;
    name: string;
    member_count: string;
    paid_total: string;
    split_total: string;
    settled_out: string;
    settled_in: string;
  }>(
    `
    SELECT
      g.id,
      g.name,
      (SELECT COUNT(*) FROM group_members gm2 WHERE gm2.group_id = g.id) AS member_count,
      COALESCE((
        SELECT SUM(e.amount_paise)
        FROM expenses e
        WHERE e.group_id = g.id AND e.paid_by = $1
      ), 0) AS paid_total,
      COALESCE((
        SELECT SUM(es.share_paise)
        FROM expense_splits es
        JOIN expenses e ON e.id = es.expense_id
        WHERE e.group_id = g.id AND es.user_id = $1
      ), 0) AS split_total,
      COALESCE((
        SELECT SUM(s.amount_paise)
        FROM settlements s
        WHERE s.group_id = g.id AND s.from_user = $1
      ), 0) AS settled_out,
      COALESCE((
        SELECT SUM(s.amount_paise)
        FROM settlements s
        WHERE s.group_id = g.id AND s.to_user = $1
      ), 0) AS settled_in
    FROM groups g
    JOIN group_members gm ON gm.group_id = g.id AND gm.user_id = $1
    ORDER BY g.id DESC
    `,
    [me.id],
  );

  return res.rows.map((row) => ({
    id: String(row.id),
    name: row.name,
    memberCount: Number(row.member_count),
    myBalancePaise:
      Number(row.paid_total) -
      Number(row.split_total) +
      Number(row.settled_out) -
      Number(row.settled_in),
  }));
}

export async function getGroup(id: string): Promise<GroupDetail | null> {
  const groupId = parsePositiveIntId(id);
  if (groupId === null) {
    return null;
  }

  const pool = getPool();
  const me = await getCurrentUser();

  const isMember = await assertGroupMember(groupId, me.id);
  if (!isMember) {
    return null;
  }

  const groupRes = await pool.query<{ id: number; name: string }>(
    `SELECT id, name FROM groups WHERE id = $1`,
    [groupId],
  );
  if (groupRes.rows.length === 0) {
    return null;
  }

  const membersRes = await pool.query<{
    id: number;
    name: string;
    email: string;
  }>(
    `
    SELECT u.id, u.name, u.email
    FROM group_members gm
    JOIN users u ON u.id = gm.user_id
    WHERE gm.group_id = $1
    ORDER BY (u.id = $2) DESC, u.id ASC
    `,
    [groupId, me.id],
  );

  const members: Member[] = membersRes.rows.map((m) => ({
    id: String(m.id),
    name: m.name,
    email: m.email,
    isMe: m.id === me.id,
  }));

  const expensesRes = await pool.query<{
    id: number;
    group_id: number;
    paid_by: number;
    description: string;
    amount_paise: number;
    created_at: Date;
  }>(
    `
    SELECT id, group_id, paid_by, description, amount_paise, created_at
    FROM expenses
    WHERE group_id = $1
    ORDER BY created_at DESC, id DESC
    `,
    [groupId],
  );

  const splitsRes = await pool.query<{
    expense_id: number;
    user_id: number;
    share_paise: number;
  }>(
    `
    SELECT es.expense_id, es.user_id, es.share_paise
    FROM expense_splits es
    JOIN expenses e ON e.id = es.expense_id
    WHERE e.group_id = $1
    ORDER BY es.expense_id, es.user_id
    `,
    [groupId],
  );

  const splitsByExpense = new Map<
    number,
    { splitBetweenIds: string[]; sharesPaise: Record<string, number> }
  >();
  for (const row of splitsRes.rows) {
    let entry = splitsByExpense.get(row.expense_id);
    if (!entry) {
      entry = { splitBetweenIds: [], sharesPaise: {} };
      splitsByExpense.set(row.expense_id, entry);
    }
    const uid = String(row.user_id);
    entry.splitBetweenIds.push(uid);
    entry.sharesPaise[uid] = row.share_paise;
  }

  const expenses: Expense[] = expensesRes.rows.map((e) => {
    const split = splitsByExpense.get(e.id);
    return {
      id: String(e.id),
      groupId: String(e.group_id),
      description: e.description,
      amountPaise: e.amount_paise,
      paidById: String(e.paid_by),
      splitBetweenIds: split?.splitBetweenIds ?? [],
      sharesPaise: split?.sharesPaise ?? {},
      createdAt: new Date(e.created_at).toISOString(),
    };
  });

  const settlementsRes = await pool.query<{
    id: number;
    group_id: number;
    from_user: number;
    to_user: number;
    amount_paise: number;
    created_at: Date;
  }>(
    `
    SELECT id, group_id, from_user, to_user, amount_paise, created_at
    FROM settlements
    WHERE group_id = $1
    ORDER BY created_at DESC, id DESC
    `,
    [groupId],
  );

  const settlements: Settlement[] = settlementsRes.rows.map((s) => ({
    id: String(s.id),
    groupId: String(s.group_id),
    fromId: String(s.from_user),
    toId: String(s.to_user),
    amountPaise: s.amount_paise,
    createdAt: new Date(s.created_at).toISOString(),
  }));

  const group: Group = {
    id: String(groupRes.rows[0].id),
    name: groupRes.rows[0].name,
    members,
    expenses,
    settlements,
  };

  const net = computeNetBalances(group);

  return {
    ...group,
    currentUserId: String(me.id),
    myBalancePaise: net[String(me.id)] ?? 0,
    debts: simplifyDebts(group, net),
  };
}

export async function createGroup(input: { name: string }): Promise<{
  id: string;
  name: string;
}> {
  const trimmed = input.name.trim();
  if (!trimmed) {
    throw new Error("Group name is required.");
  }

  const pool = getPool();
  const me = await getCurrentUser();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const groupRes = await client.query<{ id: number; name: string }>(
      `INSERT INTO groups (name) VALUES ($1) RETURNING id, name`,
      [trimmed],
    );
    const created = groupRes.rows[0];
    await client.query(
      `INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)`,
      [created.id, me.id],
    );
    await client.query("COMMIT");
    return { id: String(created.id), name: created.name };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function addMember(
  rawGroupId: string,
  input: { name: string; email: string },
): Promise<Member> {
  const groupId = parsePositiveIntId(rawGroupId);
  if (groupId === null) {
    throw new Error("Group not found.");
  }

  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();

  if (!name) {
    throw new Error("Member name is required.");
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Enter a valid email address.");
  }

  const pool = getPool();
  const me = await getCurrentUser();
  const isMember = await assertGroupMember(groupId, me.id);
  if (!isMember) {
    throw new Error("You are not a member of this group.");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    let userRow: { id: number; name: string; email: string };
    const existingUser = await client.query<{
      id: number;
      name: string;
      email: string;
    }>(`SELECT id, name, email FROM users WHERE LOWER(email) = $1 LIMIT 1`, [
      email,
    ]);

    if (existingUser.rows.length > 0) {
      userRow = existingUser.rows[0];
    } else {
      const insertedUser = await client.query<{
        id: number;
        name: string;
        email: string;
      }>(
        `INSERT INTO users (name, email) VALUES ($1, $2) RETURNING id, name, email`,
        [name, email],
      );
      userRow = insertedUser.rows[0];
    }

    const alreadyMember = await client.query(
      `SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2`,
      [groupId, userRow.id],
    );
    if (alreadyMember.rows.length > 0) {
      throw new Error("This user is already a member of the group.");
    }

    await client.query(
      `INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)`,
      [groupId, userRow.id],
    );

    await client.query("COMMIT");

    return {
      id: String(userRow.id),
      name: userRow.name,
      email: userRow.email,
      isMe: userRow.id === me.id,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function addExpense(
  rawGroupId: string,
  input: {
    description: string;
    amountPaise: number;
    paidById: string;
    splitBetweenIds: string[];
  },
): Promise<Expense> {
  const groupId = parsePositiveIntId(rawGroupId);
  if (groupId === null) {
    throw new Error("Group not found.");
  }

  const description = input.description.trim();
  if (!description) {
    throw new Error("Description is required.");
  }
  if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
    throw new Error("Amount must be greater than zero.");
  }

  const paidById = parsePositiveIntId(input.paidById);
  if (paidById === null) {
    throw new Error("Payer must be a group member.");
  }

  const uniqueSplitIds = Array.from(
    new Set(
      input.splitBetweenIds
        .map(parsePositiveIntId)
        .filter((id): id is number => id !== null),
    ),
  );
  if (uniqueSplitIds.length === 0) {
    throw new Error("Select at least one member to split between.");
  }

  const pool = getPool();
  const me = await getCurrentUser();
  const isMember = await assertGroupMember(groupId, me.id);
  if (!isMember) {
    throw new Error("You are not a member of this group.");
  }

  const membersRes = await pool.query<{ user_id: number }>(
    `SELECT user_id FROM group_members WHERE group_id = $1`,
    [groupId],
  );
  const memberSet = new Set(membersRes.rows.map((r) => r.user_id));

  if (!memberSet.has(paidById)) {
    throw new Error("Payer must be a group member.");
  }
  const validSplitIds = uniqueSplitIds.filter((id) => memberSet.has(id));
  if (validSplitIds.length !== uniqueSplitIds.length) {
    throw new Error("All split members must belong to this group.");
  }

  const splitIdStrings = validSplitIds.map(String);
  const sharesPaise = splitEquallyPaise(input.amountPaise, splitIdStrings);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const expenseRes = await client.query<{
      id: number;
      created_at: Date;
    }>(
      `
      INSERT INTO expenses (group_id, paid_by, description, amount_paise)
      VALUES ($1, $2, $3, $4)
      RETURNING id, created_at
      `,
      [groupId, paidById, description, input.amountPaise],
    );
    const expenseRow = expenseRes.rows[0];

    for (const userId of validSplitIds) {
      await client.query(
        `
        INSERT INTO expense_splits (expense_id, user_id, share_paise)
        VALUES ($1, $2, $3)
        `,
        [expenseRow.id, userId, sharesPaise[String(userId)]],
      );
    }

    await client.query("COMMIT");

    return {
      id: String(expenseRow.id),
      groupId: String(groupId),
      description,
      amountPaise: input.amountPaise,
      paidById: String(paidById),
      splitBetweenIds: splitIdStrings,
      sharesPaise,
      createdAt: new Date(expenseRow.created_at).toISOString(),
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function addSettlement(
  rawGroupId: string,
  input: {
    fromId: string;
    toId: string;
    amountPaise: number;
  },
): Promise<Settlement> {
  const groupId = parsePositiveIntId(rawGroupId);
  if (groupId === null) {
    throw new Error("Group not found.");
  }
  if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
    throw new Error("Settlement amount must be greater than zero.");
  }

  const fromId = parsePositiveIntId(input.fromId);
  const toId = parsePositiveIntId(input.toId);
  if (fromId === null || toId === null) {
    throw new Error("Both members must belong to the group.");
  }
  if (fromId === toId) {
    throw new Error("Payer and recipient cannot be the same person.");
  }

  const pool = getPool();
  const me = await getCurrentUser();
  const isMember = await assertGroupMember(groupId, me.id);
  if (!isMember) {
    throw new Error("You are not a member of this group.");
  }

  const membersRes = await pool.query<{ user_id: number }>(
    `SELECT user_id FROM group_members WHERE group_id = $1 AND user_id IN ($2, $3)`,
    [groupId, fromId, toId],
  );
  if (membersRes.rows.length !== 2) {
    throw new Error("Both members must belong to the group.");
  }

  const res = await pool.query<{ id: number; created_at: Date }>(
    `
    INSERT INTO settlements (group_id, from_user, to_user, amount_paise)
    VALUES ($1, $2, $3, $4)
    RETURNING id, created_at
    `,
    [groupId, fromId, toId, input.amountPaise],
  );

  return {
    id: String(res.rows[0].id),
    groupId: String(groupId),
    fromId: String(fromId),
    toId: String(toId),
    amountPaise: input.amountPaise,
    createdAt: new Date(res.rows[0].created_at).toISOString(),
  };
}
