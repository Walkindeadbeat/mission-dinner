"use client";

import { useEffect, useState } from "react";
import { FAMILY_MEMBERS, restaurants } from "@/data/restaurants";
import { useDinnerSync } from "@/lib/useDinnerSync";
import { supabaseConfigured, verifyAdmin } from "@/lib/supabase";
import SyncStatus from "@/components/SyncStatus";
import Notice from "@/components/Notice";

const ADMIN_PASSWORD_STORAGE_KEY = "mission-dinner-admin-password";

function readStoredPassword(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(ADMIN_PASSWORD_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredPassword(value: string | null) {
  try {
    if (value) sessionStorage.setItem(ADMIN_PASSWORD_STORAGE_KEY, value);
    else sessionStorage.removeItem(ADMIN_PASSWORD_STORAGE_KEY);
  } catch {
    // Private browsing can reject sessionStorage. The password still stays in memory.
  }
}

export default function AdminPage() {
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [password, setPassword] = useState("");
  const [adminPassword, setAdminPassword] = useState<string | null>(null);
  const sync = useDinnerSync();

  useEffect(() => {
    let cancelled = false;
    const saved = readStoredPassword();
    if (!saved || !supabaseConfigured) {
      if (!supabaseConfigured) writeStoredPassword(null);
      setReady(true);
      return;
    }
    void verifyAdmin(saved).then((result) => {
      if (cancelled) return;
      if (result.ok) setAdminPassword(saved);
      else writeStoredPassword(null);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabaseConfigured) {
      alert("Add the Supabase URL and anon key before signing in.");
      return;
    }
    setSubmitting(true);
    const result = await verifyAdmin(password);
    setSubmitting(false);
    if (result.ok) {
      writeStoredPassword(password);
      setAdminPassword(password);
      setPassword("");
      return;
    }
    if (result.reason === "not-configured") {
      alert("The admin password isn't in the database yet.");
      return;
    }
    if (result.reason === "unavailable") {
      alert("Admin sign-in isn't available until the database update is applied.");
      return;
    }
    if (result.reason === "offline") {
      alert("Couldn't check the password. Check the connection and try again.");
      return;
    }
    alert("Incorrect password");
  };

  const lock = () => {
    writeStoredPassword(null);
    setAdminPassword(null);
    setPassword("");
  };

  if (!ready) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="text-pink-600 font-medium">Loading Dad Command Center...</div>
      </main>
    );
  }

  if (!adminPassword) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <form onSubmit={handleLogin} className="mc2-card p-8 max-w-sm w-full space-y-4">
          <h1 className="text-2xl font-bold text-pink-700 text-center">Dad Command Center</h1>
          <p className="text-sm text-slate-500 text-center">Mission Dinner Admin</p>
          <input
            id="admin-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Password"
            autoComplete="current-password"
            aria-label="Admin password"
            className="w-full px-4 py-3 rounded-xl border border-pink-200 focus:outline-none focus:ring-2 focus:ring-pink-400"
          />
          <button type="submit" className="mc2-button-primary w-full" disabled={submitting}>
            {submitting ? "Checking..." : "Enter"}
          </button>
        </form>
      </main>
    );
  }

  if (!sync.configured) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="mc2-card p-8 max-w-md w-full text-center space-y-3">
          <h1 className="text-2xl font-bold text-pink-700">Dad Command Center</h1>
          <p className="text-sm text-slate-600">
            Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY before managing the shared session.
          </p>
        </div>
      </main>
    );
  }

  if (sync.loading) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="text-pink-600 font-medium">Loading Dad Command Center...</div>
      </main>
    );
  }

  const present = sync.session?.present ?? [...FAMILY_MEMBERS];
  const ranked = [...restaurants]
    .map((restaurant) => ({
      ...restaurant,
      count: sync.counts[restaurant.id] || { lifetime: 0, yearly: 0, monthly: 0, weekly: 0 },
      isHidden: sync.hiddenIds.has(restaurant.id),
    }))
    .sort((a, b) => b.count.lifetime - a.count.lifetime);

  const endRound = () => {
    if (!window.confirm("End this round and send everyone back to the list? Checked restaurants stay.")) return;
    void sync.endRound(adminPassword);
  };

  const restartSession = () => {
    if (!window.confirm("Restart the session? This clears the checks, the vote, and the current result.")) return;
    void sync.restartSession(adminPassword);
  };

  const resetWeekly = () => {
    if (!window.confirm("Reset weekly visit counts for every restaurant?")) return;
    void sync.resetCounts("weekly", adminPassword);
  };

  const resetMonthly = () => {
    if (!window.confirm("Reset monthly visit counts for every restaurant?")) return;
    void sync.resetCounts("monthly", adminPassword);
  };

  return (
    <main className="min-h-screen p-4 max-w-lg mx-auto space-y-6 pb-12">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-pink-700">Dad Command Center</h1>
          <p className="text-xs text-slate-500">
            <SyncStatus status={sync.syncStatus} />
          </p>
        </div>
        <button onClick={lock} className="text-sm text-slate-500 underline">
          Lock
        </button>
      </header>

      <Notice message={sync.notice} />

      <section className="mc2-card p-5 space-y-3">
        <h2 className="font-semibold text-slate-800">Who is Present Tonight?</h2>
        <p className="text-xs text-slate-500">Uncheck anyone not here so votes do not wait on them.</p>
        <div className="space-y-2">
          {FAMILY_MEMBERS.map((name) => (
            <label key={name} className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={present.includes(name)}
                onChange={() => void sync.toggleMemberPresent(name)}
                className="h-5 w-5 accent-pink-500"
              />
              <span className={present.includes(name) ? "font-medium" : "text-slate-400 line-through"}>
                {name}
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="mc2-card p-5 space-y-3">
        <h2 className="font-semibold text-slate-800">This Round</h2>
        <p className="text-xs text-slate-500">
          Status: {sync.session?.status || "unknown"}
          {sync.session?.mode ? ` · ${sync.session.mode}` : ""}
        </p>
        <button onClick={endRound} className="mc2-button-secondary text-sm w-full">
          End this round
        </button>
        <button onClick={restartSession} className="mc2-button-secondary text-sm w-full">
          Restart session
        </button>
      </section>

      <section className="mc2-card p-5 space-y-3">
        <h2 className="font-semibold text-slate-800">Manage Restaurants</h2>
        <p className="text-xs text-slate-500">Toggle the switch to hide a place from the family list temporarily.</p>
        <div className="flex gap-2">
          <button onClick={resetWeekly} className="mc2-button-secondary text-sm flex-1">
            Reset weekly
          </button>
          <button onClick={resetMonthly} className="mc2-button-secondary text-sm flex-1">
            Reset monthly
          </button>
        </div>
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {ranked.map((restaurant) => (
            <div
              key={restaurant.id}
              className={`flex items-center justify-between gap-3 py-2 border-b border-slate-100 ${
                restaurant.isHidden ? "opacity-50" : ""
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="font-medium text-sm truncate">{restaurant.name}</div>
                <div className="text-xs text-slate-500">
                  L:{restaurant.count.lifetime} · Y:{restaurant.count.yearly} · M:{restaurant.count.monthly} · W:
                  {restaurant.count.weekly}
                </div>
              </div>
              <button
                onClick={() => void sync.toggleHidden(restaurant.id)}
                className={`text-xs px-3 py-1.5 rounded-full border shrink-0 ${
                  restaurant.isHidden
                    ? "bg-slate-200 text-slate-600 border-slate-300"
                    : "bg-teal-100 text-teal-700 border-teal-300"
                }`}
              >
                {restaurant.isHidden ? "Hidden" : "Visible"}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="mc2-card p-5 space-y-3">
        <h2 className="font-semibold text-slate-800">Recent History</h2>
        {sync.history.length === 0 ? (
          <p className="text-sm text-slate-500">No visits confirmed yet.</p>
        ) : (
          <div className="space-y-2 text-sm">
            {sync.history.slice(0, 15).map((entry) => (
              <div key={entry.id} className="flex justify-between border-b border-slate-100 py-1.5">
                <span className="truncate pr-2">{entry.restaurant_name}</span>
                <span className="text-xs text-slate-400 shrink-0">
                  {entry.confirmed_by} · {new Date(entry.confirmed_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
