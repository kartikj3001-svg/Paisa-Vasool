"use server";

import { revalidatePath } from "next/cache";
import {
  addExpense,
  addMember,
  addSettlement,
  createGroup,
} from "@/lib/data";

export async function createGroupAction(input: { name: string }) {
  const group = await createGroup(input);
  revalidatePath("/");
  return group;
}

export async function addMemberAction(
  groupId: string,
  input: { name: string; email: string },
) {
  const member = await addMember(groupId, input);
  revalidatePath("/");
  revalidatePath(`/groups/${groupId}`);
  return member;
}

export async function addExpenseAction(
  groupId: string,
  input: {
    description: string;
    amountPaise: number;
    paidById: string;
    splitBetweenIds: string[];
  },
) {
  const expense = await addExpense(groupId, input);
  revalidatePath("/");
  revalidatePath(`/groups/${groupId}`);
  return expense;
}

export async function addSettlementAction(
  groupId: string,
  input: {
    fromId: string;
    toId: string;
    amountPaise: number;
  },
) {
  const settlement = await addSettlement(groupId, input);
  revalidatePath("/");
  revalidatePath(`/groups/${groupId}`);
  return settlement;
}
