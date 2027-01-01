export interface Member {
  id: string;
  name: string;
  email: string;
  isMe: boolean;
}

export interface Expense {
  id: string;
  groupId: string;
  description: string;
  amountPaise: number;
  paidById: string;
  splitBetweenIds: string[];
  sharesPaise: Record<string, number>;
  createdAt: string;
}

export interface Settlement {
  id: string;
  groupId: string;
  fromId: string;
  toId: string;
  amountPaise: number;
  createdAt: string;
}

export interface Group {
  id: string;
  name: string;
  members: Member[];
  expenses: Expense[];
  settlements: Settlement[];
}

export interface Debt {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amountPaise: number;
}

export interface GroupSummary {
  id: string;
  name: string;
  memberCount: number;
  myBalancePaise: number;
}

export interface GroupDetail extends Group {
  currentUserId: string;
  myBalancePaise: number;
  debts: Debt[];
}
