import { FAMILY_MEMBERS } from "../data/restaurants";

export type DinnerMode = "select" | "slot" | "vote" | "result";

export type SessionRow = {
  id: number;
  selected_ids: string[];
  mode: DinnerMode;
  top3_ids: string[];
  votes: Record<string, string>;
  present: string[];
  winner_id: string | null;
  status: string;
  updated_at: string;
};

export type CountSnapshot = {
  lifetime: number;
  yearly: number;
  monthly: number;
  weekly: number;
  last_visited: string | null;
};

export type SessionOpInput =
  | { kind: "toggle"; restaurantId: string; selected: boolean; onlyIfStatus?: string[] }
  | { kind: "present"; member: string; present: boolean; onlyIfStatus?: string[] }
  | { kind: "vote"; member: string; restaurantId: string; onlyIfStatus?: string[] }
  | { kind: "set-selection"; selectedIds: string[]; onlyIfStatus?: string[] }
  | { kind: "start-slot"; winnerId: string; onlyIfStatus?: string[] }
  | { kind: "start-vote"; top3Ids: string[]; onlyIfStatus?: string[] }
  | { kind: "finish-spin"; winnerId: string; onlyIfStatus?: string[] }
  | { kind: "finish-vote"; winnerId: string; onlyIfStatus?: string[] }
  | { kind: "start-over"; onlyIfStatus?: string[] }
  | { kind: "end-round"; onlyIfStatus?: string[] }
  | { kind: "restart"; onlyIfStatus?: string[] };

export type SessionOp = SessionOpInput & { id: number };

export function yearMonth(d: Date): string {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}

/** ISO week of the local calendar date, matching the old localStorage counter. */
export function yearWeek(d: Date): string {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return date.getUTCFullYear() + "-W" + week;
}

export function nextVisitCounts(existing: CountSnapshot | null, now: Date): CountSnapshot {
  const current = {
    lifetime: existing?.lifetime ?? 0,
    yearly: existing?.yearly ?? 0,
    monthly: existing?.monthly ?? 0,
    weekly: existing?.weekly ?? 0,
  };
  if (existing?.last_visited) {
    const last = new Date(existing.last_visited);
    if (!Number.isNaN(last.getTime())) {
      if (last.getFullYear() !== now.getFullYear()) current.yearly = 0;
      if (yearMonth(last) !== yearMonth(now)) current.monthly = 0;
      if (yearWeek(last) !== yearWeek(now)) current.weekly = 0;
    }
  }
  return {
    lifetime: current.lifetime + 1,
    yearly: current.yearly + 1,
    monthly: current.monthly + 1,
    weekly: current.weekly + 1,
    last_visited: now.toISOString(),
  };
}

export function shouldApplyServerTime(incomingIso: string | null | undefined, lastSeenMs: number): boolean {
  if (!incomingIso) return true;
  const incoming = Date.parse(incomingIso);
  if (!Number.isFinite(incoming)) return true;
  return incoming >= lastSeenMs;
}

export function orderedPresent(names: Iterable<string>): string[] {
  const set = new Set(names);
  const ordered: string[] = FAMILY_MEMBERS.filter((name) => set.has(name));
  for (const name of Array.from(set)) {
    if (!ordered.includes(name)) ordered.push(name);
  }
  return ordered;
}

export function applySessionOp(base: SessionRow, op: SessionOp): SessionRow {
  switch (op.kind) {
    case "toggle": {
      if (op.selected) {
        if (base.selected_ids.includes(op.restaurantId)) return base;
        return { ...base, selected_ids: [...base.selected_ids, op.restaurantId] };
      }
      if (!base.selected_ids.includes(op.restaurantId)) return base;
      return {
        ...base,
        selected_ids: base.selected_ids.filter((id) => id !== op.restaurantId),
      };
    }
    case "present": {
      const set = new Set(base.present);
      if (op.present) set.add(op.member);
      else set.delete(op.member);
      return { ...base, present: orderedPresent(set) };
    }
    case "vote":
      return { ...base, votes: { ...base.votes, [op.member]: op.restaurantId } };
    case "set-selection":
      return { ...base, selected_ids: op.selectedIds };
    case "start-slot":
      return { ...base, mode: "slot", winner_id: op.winnerId, status: "spinning" };
    case "start-vote":
      return {
        ...base,
        mode: "vote",
        top3_ids: op.top3Ids,
        votes: {},
        winner_id: null,
        status: "voting",
      };
    case "finish-spin":
    case "finish-vote":
      return { ...base, mode: "result", winner_id: op.winnerId, status: "result" };
    case "start-over":
    case "end-round":
      return {
        ...base,
        mode: "select",
        top3_ids: [],
        votes: {},
        winner_id: null,
        status: "selecting",
      };
    case "restart":
      return {
        ...base,
        mode: "select",
        selected_ids: [],
        top3_ids: [],
        votes: {},
        winner_id: null,
        status: "selecting",
      };
  }
}

export function applySessionOps(base: SessionRow, ops: SessionOp[]): SessionRow {
  return ops.reduce(applySessionOp, base);
}

export function reconcileSession(
  current: SessionRow,
  saved: SessionRow | null,
  ops: SessionOp[],
  completedId: number,
  lastAppliedId: number
): { session: SessionRow; ops: SessionOp[]; lastAppliedId: number; ignored: boolean } {
  const remaining = ops.filter((op) => op.id !== completedId);
  if (!saved || completedId < lastAppliedId) {
    return { session: current, ops: remaining, lastAppliedId, ignored: true };
  }
  return {
    session: applySessionOps(saved, remaining),
    ops: remaining,
    lastAppliedId: completedId,
    ignored: false,
  };
}

export function interpretClaim(
  updatedRows: number,
  currentStatus: string | null | undefined,
  currentWinner: string | null | undefined,
  winnerId: string
): "claimed" | "already" | "error" {
  if (updatedRows > 0) return "claimed";
  if (currentStatus === "confirmed" && currentWinner === winnerId) return "already";
  return "error";
}

export function membersStillVoting(votes: Record<string, string>, present: string[]): string[] {
  return present.filter((name) => !votes[name]);
}

/** Highest vote among present members. Ties keep the earlier option id. */
export function tallyWinner(votes: Record<string, string>, present: string[], optionIds: string[]): string | null {
  if (optionIds.length === 0) return null;
  const counts: Record<string, number> = {};
  for (const name of present) {
    const id = votes[name];
    if (!id) continue;
    counts[id] = (counts[id] || 0) + 1;
  }
  let bestId = optionIds[0];
  let best = 0;
  for (const id of optionIds) {
    const count = counts[id] ?? 0;
    if (count > best) {
      best = count;
      bestId = id;
    }
  }
  return bestId;
}

export function presentVoteCount(votes: Record<string, string>, present: string[], restaurantId: string): number {
  return present.filter((name) => votes[name] === restaurantId).length;
}

export function presentVoterNames(votes: Record<string, string>, present: string[], restaurantId: string): string[] {
  return present.filter((name) => votes[name] === restaurantId);
}
