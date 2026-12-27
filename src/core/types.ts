export interface Tx {
  id: string;
  /** Время как в файле, для показа */
  timestamp: string;
  /** То же время в миллисекундах, для расчётов */
  time: number;
  from: string;
  to: string;
  amount: number;
  channel: string;
  city: string;
  senderAge: number;
}

export type RuleId =
  | "chain" | "split" | "cycle" | "fanin" | "structuring" | "burst"
  | "travel" | "amount" | "transit" | "newAccount" | "newReceiver" | "night" | "payout" | "collection" | "hold" | "noShops";

/** Сработавший признак. weight от 0 до 1: насколько сильно он поднимает риск. */
export interface Finding {
  rule: RuleId;
  weight: number;
  /** Слабые признаки сами по себе не могут дать высокий риск */
  strong: boolean;
  text: string;
}

export type Level = "low" | "medium" | "high";

export interface Score {
  score: number;
  level: Level;
  reasons: string[];
  findings: Finding[];
}

export type SchemeKind =
  | "chain" | "split" | "cycle" | "fanin" | "structuring" | "burst" | "travel" | "amount";

/** Схема: группа операций, которые подозрительны вместе. */
export interface Scheme {
  id: string;
  kind: SchemeKind;
  txIds: string[];
  /** Роль каждого счёта, простыми словами */
  roles: Record<string, string>;
  /** Вклад схемы в риск счёта, от 0 до 1 */
  accountWeights: Record<string, number>;
  summary: string;
  total: number;
  score: number;
}

export interface Account {
  id: string;
  score: Score;
  sent: number;
  received: number;
  txIds: string[];
  isShop: boolean;
  schemeIds: string[];
}

export interface Analysis {
  txs: Tx[];
  txById: Map<string, Tx>;
  txScores: Map<string, Score>;
  accounts: Map<string, Account>;
  schemes: Scheme[];
  /** Группы счетов, связанных подозрительными переводами */
  communities: string[][];
  totalAmount: number;
}
