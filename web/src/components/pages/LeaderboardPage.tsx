"use client";

import React, { useEffect, useState } from "react";
import { Award, ChevronRight, Edit3, Loader2, ShieldCheck, Trophy } from "lucide-react";
import { useAppState } from "@/lib/appState";
import { platformApi, resolveMediaUrl, type ApiProfile } from "@/lib/api";
import { GlassCard } from "../shared/MotionPrimitives";

type TabKey = "global" | "friends" | "guilds";

interface GuildEntry {
  rank: number;
  guild: string;
  members: number;
  avg_form_score: number;
  consistency_index: number;
  total_reps: number;
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function LeaderboardPage() {
  const { user, openUserProfile } = useAppState();
  const [tab, setTab] = useState<TabKey>("global");
  const [profiles, setProfiles] = useState<ApiProfile[]>([]);
  const [guilds, setGuilds] = useState<GuildEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    platformApi
      .getLeaderboard(tab)
      .then((res) => {
        if (cancelled) return;
        if (tab === "guilds") {
          setGuilds(res.entries as unknown as GuildEntry[]);
        } else {
          setProfiles(res.entries as unknown as ApiProfile[]);
        }
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(err instanceof Error ? err.message : "Could not load leaderboard.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab]);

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
          <p className="mt-0.5 text-xs text-slateGray">
            Click any athlete row to open their full Kinematic Passport profile.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openUserProfile(user.userId)}
            className="glass-card-strong inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 text-xs font-bold text-vitalityTeal hover:border-vitalityTeal"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit My Profile
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3.5 py-1.5 text-xs font-semibold text-vitalityTeal">
            <ShieldCheck className="h-4 w-4" />
            Form Score (%) &amp; Consistency
          </span>
        </div>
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

      {errorMsg && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-formError">
          {errorMsg}
        </div>
      )}

      {/* Rankings Table */}
      <GlassCard strong className="overflow-hidden p-2 sm:p-4">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-sm text-slateGray">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-vitalityTeal" />
            Loading standings...
          </div>
        ) : tab === "guilds" ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slateGray">
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Guild</th>
                  <th className="px-4 py-3">Avg Form Score (%)</th>
                  <th className="px-4 py-3">Consistency</th>
                  <th className="px-4 py-3 text-right">Total Reps</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {guilds.map((g) => (
                  <tr key={g.guild} className="hover:bg-slate-50/80">
                    <td className="px-4 py-4">
                      <RankBadge rank={g.rank} />
                    </td>
                    <td className="px-4 py-4">
                      <div className="font-bold text-slateNavy">{g.guild}</div>
                      <div className="text-xs text-slateGray">{g.members} tracked athletes</div>
                    </td>
                    <td className="px-4 py-4">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-formPass tabular-nums">
                        <Award className="h-3.5 w-3.5" />
                        {g.avg_form_score.toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-4 py-4 tabular-nums text-xs font-bold text-slateNavy">{g.consistency_index}</td>
                    <td className="px-4 py-4 text-right tabular-nums text-xs font-semibold text-slateGray">
                      {g.total_reps.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slateGray">
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Athlete</th>
                  <th className="px-4 py-3">Form Score (%)</th>
                  <th className="px-4 py-3">Consistency</th>
                  <th className="px-4 py-3 text-right">Valid Reps</th>
                  <th className="px-2 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {profiles.map((p) => {
                  const isMe = p.user_id === user.userId;
                  const avatarSrc = resolveMediaUrl(p.avatar_url);
                  return (
                    <tr
                      key={p.user_id}
                      onClick={() => openUserProfile(p.user_id)}
                      className={`cursor-pointer transition ${
                        isMe ? "bg-teal-50/70 hover:bg-teal-50" : "hover:bg-slate-50/90"
                      }`}
                    >
                      <td className="px-4 py-4">
                        <RankBadge rank={p.rank ?? p.global_rank} />
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-3">
                          {avatarSrc ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={avatarSrc} alt={p.name} className="h-10 w-10 rounded-xl object-cover" />
                          ) : (
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-azure text-xs font-extrabold text-white">
                              {initialsOf(p.name)}
                            </div>
                          )}
                          <div>
                            <div className="flex items-center gap-1.5 font-bold text-slateNavy">
                              <span>{p.name}</span>
                              {isMe && (
                                <span className="rounded-full bg-brand-gradient px-2 py-0.5 text-[10px] font-bold text-white">
                                  You
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slateGray">
                              {p.handle} · {p.guild}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-formPass tabular-nums">
                          <Award className="h-3.5 w-3.5" />
                          {p.avg_form_score.toFixed(1)}%
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2.5">
                          <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full bg-teal-azure" style={{ width: `${p.consistency_index}%` }} />
                          </div>
                          <span className="tabular-nums text-xs font-bold text-slateNavy">{p.consistency_index}</span>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-right tabular-nums text-xs font-semibold text-slateGray">
                        {p.lifetime_reps.toLocaleString()}
                      </td>
                      <td className="px-2 py-4 text-right text-slateGray">
                        <ChevronRight className="inline h-4 w-4" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>
    </div>
  );
}

function RankBadge({ rank }: { rank: number }) {
  return (
    <span
      className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-extrabold tabular-nums ${
        rank === 1
          ? "bg-amber-100 text-formWarn"
          : rank === 2
          ? "bg-slate-200 text-slateNavy"
          : rank === 3
          ? "bg-orange-100 text-orange-700"
          : "bg-slate-100 text-slateGray"
      }`}
    >
      {rank === 1 ? <Trophy className="h-4 w-4" /> : rank}
    </span>
  );
}
