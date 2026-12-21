"use client";

import React, { useState } from "react";
import { Award, ShieldCheck, Trophy } from "lucide-react";
import { GlassCard } from "../shared/MotionPrimitives";

type TabKey = "global" | "friends" | "guilds";

interface StandingRow {
  rank: number;
  name: string;
  sub: string;
  formScore: number;
  consistency: number;
  reps: string;
  highlight?: boolean;
}

const STANDINGS: Record<TabKey, StandingRow[]> = {
  global: [
    { rank: 1, name: "Elena Rivera", sub: "Austin Mobility Lab", formScore: 98.4, consistency: 96, reps: "24,180" },
    { rank: 2, name: "Kenji Takahashi", sub: "Tokyo Calisthenics", formScore: 97.9, consistency: 94, reps: "19,440" },
    { rank: 3, name: "Sonia Kowalski", sub: "Warsaw Strength Co.", formScore: 97.2, consistency: 95, reps: "21,090" },
    { rank: 4, name: "Maya Patel (You)", sub: "Chicago Loop Guild", formScore: 93.6, consistency: 91, reps: "18,420", highlight: true },
    { rank: 5, name: "Marcus Chen", sub: "SF Bay Athletic", formScore: 92.8, consistency: 89, reps: "28,700" },
  ],
  friends: [
    { rank: 1, name: "Elena Rivera", sub: "Streak: 29 days", formScore: 98.4, consistency: 96, reps: "24,180" },
    { rank: 2, name: "Maya Patel (You)", sub: "Streak: 19 days", formScore: 93.6, consistency: 91, reps: "18,420", highlight: true },
    { rank: 3, name: "Marcus Chen", sub: "Streak: 14 days", formScore: 92.8, consistency: 89, reps: "28,700" },
    { rank: 4, name: "Priya Nair", sub: "Streak: 11 days", formScore: 91.5, consistency: 87, reps: "12,950" },
  ],
  guilds: [
    { rank: 1, name: "Austin Mobility Lab", sub: "148 active athletes", formScore: 95.8, consistency: 93, reps: "1.4M" },
    { rank: 2, name: "Chicago Loop Guild", sub: "92 active athletes", formScore: 94.1, consistency: 90, reps: "890K", highlight: true },
    { rank: 3, name: "Nordic Posture Collective", sub: "114 active athletes", formScore: 93.4, consistency: 89, reps: "1.1M" },
    { rank: 4, name: "SF Bay Athletic", sub: "210 active athletes", formScore: 91.9, consistency: 86, reps: "2.3M" },
  ],
};

export function LeaderboardPage() {
  const [tab, setTab] = useState<TabKey>("global");
  const rows = STANDINGS[tab];

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-vitalityTeal">
            Technique Over Ego Lifting
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slateNavy sm:text-3xl">
            Form-Ranked Leaderboard
          </h1>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3.5 py-1.5 text-xs font-semibold text-vitalityTeal">
          <ShieldCheck className="h-4 w-4" />
          Ranked by Form Score (%) &amp; Consistency
        </span>
      </div>

      {/* Multi-Tab Selector */}
      <div className="glass-subtle inline-flex rounded-full p-1" role="tablist" aria-label="Leaderboard scope">
        {([
          { id: "global", label: "Global" },
          { id: "friends", label: "Friends" },
          { id: "guilds", label: "Gym Guilds" },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`min-h-[42px] rounded-full px-5 text-xs font-bold transition ${
              tab === t.id
                ? "bg-brand-gradient text-white shadow-teal-glow"
                : "text-slateGray hover:text-slateNavy"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Rankings Table */}
      <GlassCard strong className="overflow-hidden p-2 sm:p-4">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slateGray">
                <th className="px-4 py-3">Rank</th>
                <th className="px-4 py-3">{tab === "guilds" ? "Guild" : "Athlete"}</th>
                <th className="px-4 py-3">Form Score (%)</th>
                <th className="px-4 py-3">Consistency Index</th>
                <th className="px-4 py-3 text-right">Valid Reps</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr
                  key={r.name}
                  className={r.highlight ? "bg-teal-50/70" : "hover:bg-slate-50/80"}
                >
                  <td className="px-4 py-4">
                    <span
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-extrabold tabular-nums ${
                        r.rank === 1
                          ? "bg-amber-100 text-formWarn"
                          : r.rank === 2
                          ? "bg-slate-200 text-slateNavy"
                          : r.rank === 3
                          ? "bg-orange-100 text-orange-700"
                          : "bg-slate-100 text-slateGray"
                      }`}
                    >
                      {r.rank === 1 ? <Trophy className="h-4 w-4" /> : r.rank}
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <div className="font-bold text-slateNavy">{r.name}</div>
                    <div className="text-xs text-slateGray">{r.sub}</div>
                  </td>
                  <td className="px-4 py-4">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-formPass tabular-nums">
                      <Award className="h-3.5 w-3.5" />
                      {r.formScore.toFixed(1)}%
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-2.5">
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-teal-azure" style={{ width: `${r.consistency}%` }} />
                      </div>
                      <span className="tabular-nums text-xs font-bold text-slateNavy">{r.consistency}</span>
                    </div>
                  </td>
                  <td className="px-4 py-4 text-right tabular-nums text-xs font-semibold text-slateGray">
                    {r.reps}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  );
}
