import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { restaurants } from "../data/restaurants.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const rpcMigration = readFileSync(
  join(root, "supabase/migrations/20261210220000_rpc_functions.sql"),
  "utf8"
);

function walk(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".next" || entry === ".git") continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) files.push(...walk(path));
    else files.push(path);
  }
  return files;
}

test("the SQL allowlist matches the restaurant list", () => {
  const block = rpcMigration.split("-- restaurant-allowlist:start")[1]?.split("-- restaurant-allowlist:end")[0];
  assert.ok(block);
  const pairs = [...block.matchAll(/when p_id = '([^']+)' then '(.*)'/g)].map((match) => [match[1], match[2]]);
  assert.deepEqual(
    pairs,
    restaurants.map((restaurant) => [restaurant.id, restaurant.name])
  );
});

test("family writes go through named RPC functions", () => {
  const names = [
    "ensure_session()",
    "toggle_selection(",
    "set_selection(",
    "set_member_present(",
    "hide_restaurant(",
    "show_restaurant(",
    "start_slot(",
    "start_vote(",
    "cast_vote(",
    "finish_spin(",
    "finish_vote(",
    "start_over(",
    "confirm_visit(",
    "verify_admin(",
    "reset_weekly_counts(",
    "reset_monthly_counts(",
    "end_round(",
    "restart_session(",
  ];
  for (const name of names) {
    assert.ok(rpcMigration.includes(`function public.${name}`), name);
  }
  assert.match(rpcMigration, /security definer/);
  assert.match(rpcMigration, /set search_path = ''/);
  assert.doesNotMatch(rpcMigration, /\$2[aby]\$\d{2}\$/);
});

test("the app no longer writes tables directly or ships an admin password", () => {
  const sources = walk(join(root, "src")).filter((path) => /\.(ts|tsx)$/.test(path) && !path.endsWith(".test.ts"));
  for (const path of sources) {
    const text = readFileSync(path, "utf8");
    assert.doesNotMatch(text, /NEXT_PUBLIC_ADMIN_PASSWORD/, path);
    assert.doesNotMatch(text, /\.(insert|update|upsert)\(/, path);
    assert.doesNotMatch(
      text,
      /\.from\(\s*["'](?:sessions|visit_counts|history|hidden)["']\)[\s\S]{0,120}\.delete\(/,
      path
    );
  }
});
