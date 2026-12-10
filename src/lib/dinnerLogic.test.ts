import assert from "node:assert/strict";
import test from "node:test";
import {
  applySessionOp,
  applySessionOps,
  interpretClaim,
  membersStillVoting,
  nextVisitCounts,
  reconcileSession,
  shouldApplyServerTime,
  tallyWinner,
  type SessionRow,
} from "./dinnerLogic.ts";

function session(overrides: Partial<SessionRow> = {}): SessionRow {
  return {
    id: 1,
    selected_ids: [],
    mode: "select",
    top3_ids: [],
    votes: {},
    present: ["Mom", "Dad", "Grace", "Sophia", "Kate"],
    winner_id: null,
    status: "selecting",
    updated_at: "2026-08-01T00:00:00.000Z",
    ...overrides,
  };
}

test("first visit starts every counter at one", () => {
  const next = nextVisitCounts(null, new Date(2026, 7, 10, 18, 0, 0));
  assert.equal(next.lifetime, 1);
  assert.equal(next.yearly, 1);
  assert.equal(next.monthly, 1);
  assert.equal(next.weekly, 1);
});

test("a visit in the same week increments every counter", () => {
  const now = new Date(2026, 7, 10, 18, 0, 0);
  const last = new Date(2026, 7, 10, 12, 0, 0);
  const next = nextVisitCounts(
    { lifetime: 4, yearly: 2, monthly: 2, weekly: 1, last_visited: last.toISOString() },
    now
  );
  assert.equal(next.lifetime, 5);
  assert.equal(next.yearly, 3);
  assert.equal(next.monthly, 3);
  assert.equal(next.weekly, 2);
});

test("a new week resets weekly and keeps the month", () => {
  const now = new Date(2026, 7, 10, 18, 0, 0);
  const last = new Date(2026, 7, 9, 18, 0, 0);
  const next = nextVisitCounts(
    { lifetime: 4, yearly: 2, monthly: 2, weekly: 3, last_visited: last.toISOString() },
    now
  );
  assert.equal(next.weekly, 1);
  assert.equal(next.monthly, 3);
  assert.equal(next.yearly, 3);
  assert.equal(next.lifetime, 5);
});

test("a new month resets monthly and weekly", () => {
  const now = new Date(2026, 8, 2, 18, 0, 0);
  const last = new Date(2026, 7, 20, 18, 0, 0);
  const next = nextVisitCounts(
    { lifetime: 4, yearly: 2, monthly: 2, weekly: 2, last_visited: last.toISOString() },
    now
  );
  assert.equal(next.monthly, 1);
  assert.equal(next.weekly, 1);
  assert.equal(next.yearly, 3);
  assert.equal(next.lifetime, 5);
});

test("a new year resets yearly, monthly, and weekly", () => {
  const now = new Date(2026, 0, 3, 18, 0, 0);
  const last = new Date(2025, 11, 20, 18, 0, 0);
  const next = nextVisitCounts(
    { lifetime: 10, yearly: 8, monthly: 2, weekly: 1, last_visited: last.toISOString() },
    now
  );
  assert.equal(next.lifetime, 11);
  assert.equal(next.yearly, 1);
  assert.equal(next.monthly, 1);
  assert.equal(next.weekly, 1);
});

test("votes from two phones merge instead of replacing each other", () => {
  const base = session({ votes: {}, status: "voting", mode: "vote" });
  const withMom = applySessionOp(base, {
    id: 1,
    kind: "vote",
    member: "Mom",
    restaurantId: "cava",
  });
  const serverSawSophia = { ...base, votes: { Sophia: "chipotle" } };
  const merged = applySessionOps(serverSawSophia, [
    { id: 1, kind: "vote", member: "Mom", restaurantId: "cava" },
  ]);
  assert.deepEqual(withMom.votes, { Mom: "cava" });
  assert.deepEqual(merged.votes, { Sophia: "chipotle", Mom: "cava" });
});

test("an older save does not wipe a newer checkbox", () => {
  const ops = [
    { id: 1, kind: "toggle" as const, restaurantId: "cava", selected: true },
    { id: 2, kind: "toggle" as const, restaurantId: "chipotle", selected: true },
  ];
  const current = session({ selected_ids: ["cava", "chipotle"] });
  const newerFirst = reconcileSession(
    current,
    session({ selected_ids: ["chipotle"], updated_at: "2026-08-01T00:00:02.000Z" }),
    ops,
    2,
    0
  );
  assert.deepEqual(newerFirst.session.selected_ids, ["chipotle", "cava"]);
  const olderLater = reconcileSession(
    newerFirst.session,
    session({ selected_ids: ["cava"], updated_at: "2026-08-01T00:00:01.000Z" }),
    newerFirst.ops,
    1,
    newerFirst.lastAppliedId
  );
  assert.equal(olderLater.ignored, true);
  assert.deepEqual(olderLater.session.selected_ids, ["chipotle", "cava"]);
});

test("claiming a visit is single-use for the same result", () => {
  assert.equal(interpretClaim(1, "result", "cava", "cava"), "claimed");
  assert.equal(interpretClaim(0, "confirmed", "cava", "cava"), "already");
  assert.equal(interpretClaim(0, "result", "cava", "cava"), "error");
  assert.equal(interpretClaim(0, "confirmed", "chipotle", "cava"), "error");
});

test("only present members are still waiting to vote", () => {
  const votes = { Mom: "cava", Kate: "chipotle" };
  const present = ["Mom", "Dad", "Grace"];
  assert.deepEqual(membersStillVoting(votes, present), ["Dad", "Grace"]);
  assert.equal(tallyWinner(votes, present, ["cava", "chipotle", "dos-bros"]), "cava");
});

test("start over clears the round and keeps the checks", () => {
  const next = applySessionOp(
    session({
      selected_ids: ["cava"],
      mode: "result",
      top3_ids: ["cava", "chipotle", "dos-bros"],
      votes: { Mom: "cava" },
      winner_id: "cava",
      status: "confirmed",
    }),
    { id: 1, kind: "start-over" }
  );
  assert.deepEqual(next.selected_ids, ["cava"]);
  assert.equal(next.mode, "select");
  assert.deepEqual(next.top3_ids, []);
  assert.deepEqual(next.votes, {});
  assert.equal(next.winner_id, null);
  assert.equal(next.status, "selecting");
});

test("restart clears the checks as well as the round", () => {
  const next = applySessionOp(
    session({ selected_ids: ["cava"], status: "voting", mode: "vote", top3_ids: ["cava"] }),
    { id: 1, kind: "restart" }
  );
  assert.deepEqual(next.selected_ids, []);
  assert.equal(next.mode, "select");
  assert.equal(next.status, "selecting");
  assert.equal(next.winner_id, null);
});

test("end round matches start over", () => {
  const base = session({ selected_ids: ["cava"], mode: "slot", status: "spinning", winner_id: "cava" });
  const ended = applySessionOp(base, { id: 1, kind: "end-round" });
  const restarted = applySessionOp(base, { id: 2, kind: "start-over" });
  assert.deepEqual(ended, restarted);
});

test("server rows older than the last one we applied are ignored", () => {
  const seen = Date.parse("2026-08-03T00:00:00.000Z");
  assert.equal(shouldApplyServerTime("2026-08-02T00:00:00.000Z", seen), false);
  assert.equal(shouldApplyServerTime("2026-08-03T00:00:00.000Z", seen), true);
  assert.equal(shouldApplyServerTime("2026-08-04T00:00:00.000Z", seen), true);
});
