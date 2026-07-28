"use client";

import { useState, useEffect } from "react";
import { Restaurant, FAMILY_MEMBERS } from "@/data/restaurants";
import { loadPresent } from "@/lib/storage";

type Props = {
  options: Restaurant[]; // the 3 chosen
  currentMember: string;
  onResult: (r: Restaurant) => void;
  onCancel: () => void;
};

export default function VotePanel({ options, currentMember, onResult, onCancel }: Props) {
  const [present, setPresent] = useState<string[]>([]);
  const [votes, setVotes] = useState<Record<string, string>>({});
  const [myVote, setMyVote] = useState<string | null>(null);

  useEffect(() => {
    setPresent(loadPresent());
  }, []);

  const castVote = (restaurantId: string) => {
    setMyVote(restaurantId);
    setVotes((prev) => ({ ...prev, [currentMember]: restaurantId }));
  };

  // Simple local majority for now (single device). In multi-device we would sync via Supabase.
  const getWinner = () => {
    const counts: Record<string, number> = {};
    Object.values(votes).forEach((id) => {
      counts[id] = (counts[id] || 0) + 1;
    });
    let bestId = options[0]?.id;
    let bestCount = 0;
    for (const [id, c] of Object.entries(counts)) {
      if (c > bestCount) {
        bestCount = c;
        bestId = id;
      }
    }
    return options.find((o) => o.id === bestId) || options[0];
  };

  const allVoted = present.every((m) => votes[m]);
  const winner = allVoted ? getWinner() : null;

  return (
    <div className="mc2-card p-6 space-y-5">
      <h2 className="text-xl font-bold text-pink-700 text-center">Top 3 Vote</h2>
      <p className="text-sm text-slate-500 text-center">
        Present: {present.join(", ")}
      </p>

      <div className="space-y-3">
        {options.map((r) => {
          const voteCount = Object.values(votes).filter((v) => v === r.id).length;
          const isMyChoice = myVote === r.id;
          return (
            <button
              key={r.id}
              onClick={() => castVote(r.id)}
              className={`w-full text-left p-4 rounded-xl border-2 transition ${
                isMyChoice
                  ? "border-pink-500 bg-pink-50"
                  : "border-slate-200 bg-white hover:border-pink-300"
              }`}
            >
              <div className="font-semibold">{r.name}</div>
              <div className="text-xs text-slate-500 mt-1">{voteCount} vote{voteCount !== 1 ? "s" : ""}</div>
            </button>
          );
        })}
      </div>

      {winner && (
        <div className="space-y-3 pt-2 border-t border-pink-100">
          <div className="text-center text-teal-700 font-medium">Winner by vote</div>
          <div className="text-center text-xl font-bold">{winner.name}</div>
          <button onClick={() => onResult(winner)} className="mc2-button-teal w-full">
            Continue
          </button>
        </div>
      )}

      {!winner && (
        <p className="text-xs text-center text-slate-400">
          Waiting for all present members to vote (on this device for now).
        </p>
      )}

      <button onClick={onCancel} className="text-sm text-slate-500 underline w-full text-center">
        Back to list
      </button>
    </div>
  );
}
