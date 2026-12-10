"use client";

import { useState } from "react";
import { Restaurant, FAMILY_MEMBERS } from "@/data/restaurants";

type Props = {
  options: Restaurant[];
  currentMember: string;
  presentMembers?: readonly string[];
  onResult: (r: Restaurant) => void;
  onCancel: () => void;
};

export default function VotePanel({
  options,
  currentMember,
  presentMembers = FAMILY_MEMBERS,
  onResult,
  onCancel,
}: Props) {
  const [votes, setVotes] = useState<Record<string, string>>({});
  const [myVote, setMyVote] = useState<string | null>(null);
  const present = [...presentMembers];

  const castVote = (restaurantId: string) => {
    setMyVote(restaurantId);
    setVotes((prev) => ({ ...prev, [currentMember]: restaurantId }));
  };

  const getWinner = () => {
    const counts: Record<string, number> = {};
    for (const name of present) {
      const id = votes[name];
      if (!id) continue;
      counts[id] = (counts[id] || 0) + 1;
    }
    let bestId = options[0]?.id;
    let bestCount = 0;
    for (const [id, count] of Object.entries(counts)) {
      if (count > bestCount) {
        bestCount = count;
        bestId = id;
      }
    }
    return options.find((option) => option.id === bestId) || options[0];
  };

  const allVoted = present.length > 0 && present.every((member) => votes[member]);
  const winner = allVoted ? getWinner() : null;
  const waiting = present.filter((member) => !votes[member]);

  return (
    <div className="mc2-card p-6 space-y-5">
      <h2 className="text-xl font-bold text-pink-700 text-center">Top 3 Vote</h2>
      <p className="text-sm text-slate-500 text-center">Present: {present.join(", ")}</p>

      <div className="space-y-3">
        {options.map((restaurant) => {
          const voteCount = present.filter((member) => votes[member] === restaurant.id).length;
          const isMyChoice = myVote === restaurant.id;
          return (
            <button
              key={restaurant.id}
              onClick={() => castVote(restaurant.id)}
              className={`w-full text-left p-4 rounded-xl border-2 transition ${
                isMyChoice ? "border-pink-500 bg-pink-50" : "border-slate-200 bg-white hover:border-pink-300"
              }`}
            >
              <div className="font-semibold">{restaurant.name}</div>
              <div className="text-xs text-slate-500 mt-1">
                {voteCount} vote{voteCount !== 1 ? "s" : ""}
              </div>
            </button>
          );
        })}
      </div>

      {winner ? (
        <div className="space-y-3 pt-2 border-t border-pink-100">
          <div className="text-center text-teal-700 font-medium">Winner by vote</div>
          <div className="text-center text-xl font-bold">{winner.name}</div>
          <button onClick={() => onResult(winner)} className="mc2-button-teal w-full">
            Continue
          </button>
        </div>
      ) : (
        <p className="text-xs text-center text-slate-400">
          {present.length === 0 ? "Nobody is marked present." : `Waiting on ${waiting.join(", ")}`}
        </p>
      )}

      <button onClick={onCancel} className="text-sm text-slate-500 underline w-full text-center">
        Back to list
      </button>
    </div>
  );
}
