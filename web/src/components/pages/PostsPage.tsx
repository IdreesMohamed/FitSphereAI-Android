"use client";

import React, { useState } from "react";
import { Award, Copy, Heart, MessageCircle, ShieldCheck } from "lucide-react";
import { useAppState, type ExerciseId } from "@/lib/appState";
import { GlassCard, SoftAzureButton } from "../shared/MotionPrimitives";
import { SkeletonCanvas } from "../shared/SkeletonCanvas";

interface FeedPost {
  id: string;
  author: string;
  handle: string;
  initials: string;
  timeAgo: string;
  exercise: ExerciseId;
  title: string;
  caption: string;
  formScore: number;
  volume: string;
  kudos: number;
  comments: Array<{ user: string; text: string }>;
}

const INITIAL_POSTS: FeedPost[] = [
  {
    id: "p1",
    author: "Elena Rivera",
    handle: "@elenaflows",
    initials: "ER",
    timeAgo: "2h ago",
    exercise: "squats",
    title: "3×15 Deep Air Squats — Zero Valgus",
    caption: "Added 2 minutes of banded ankle work before recording this anonymized skeletal replay. Depth hit 88° smoothly on every rep!",
    formScore: 97,
    volume: "45 Valid Reps",
    kudos: 42,
    comments: [{ user: "Marcus", text: "Rock-solid knee tracking on the concentric!" }],
  },
  {
    id: "p2",
    author: "Liam O'Connor",
    handle: "@liamcalisthenics",
    initials: "LO",
    timeAgo: "5h ago",
    exercise: "pushups",
    title: "Tempo Push-ups (45° Tuck)",
    caption: "Focused on keeping elbows under 60° and zero hip sag during the final 4 reps. Privacy-first mesh only — zero raw video shared.",
    formScore: 94,
    volume: "36 Valid Reps",
    kudos: 28,
    comments: [{ user: "Maya", text: "Super crisp spinal line!" }],
  },
  {
    id: "p3",
    author: "Priya Nair",
    handle: "@priyacore",
    initials: "PN",
    timeAgo: "1d ago",
    exercise: "planks",
    title: "Iron Plank Isometric Hold",
    caption: "Held neutral 179° hip line for 90 seconds without piking. Calm breathwork makes the difference.",
    formScore: 96,
    volume: "90s Static Hold",
    kudos: 64,
    comments: [],
  },
];

export function PostsPage() {
  const { launchStudioWith, highContrastSkeleton } = useAppState();
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-vitalityTeal">
            Privacy-First Form Feed
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slateNavy sm:text-3xl">
            Community Posts
          </h1>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-vitalityTeal">
          <ShieldCheck className="h-4 w-4" />
          Anonymized Mesh Replays Only
        </span>
      </div>

      <div className="space-y-5">
        {INITIAL_POSTS.map((post) => {
          const isLiked = !!liked[post.id];
          return (
            <GlassCard key={post.id} strong className="overflow-hidden p-5">
              {/* Author Row */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-azureWash text-xs font-extrabold text-azureDeep">
                    {post.initials}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slateNavy">
                      {post.author}{" "}
                      <span className="font-medium text-slateGray">{post.handle}</span>
                    </div>
                    <div className="text-xs text-slateGray">{post.timeAgo} • {post.volume}</div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-formPass tabular-nums">
                  <Award className="h-3.5 w-3.5" />
                  {post.formScore}% Form
                </span>
              </div>

              <h2 className="mt-3 text-base font-bold text-slateNavy">{post.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-slateGray">{post.caption}</p>

              {/* Anonymized Skeletal Replay Canvas */}
              <div className="relative mt-4 aspect-[16/9] overflow-hidden rounded-2xl border border-slate-200/80">
                <SkeletonCanvas
                  exercise={post.exercise}
                  playing
                  highContrast={highContrastSkeleton}
                  label={`Anonymized skeletal replay of ${post.title}`}
                />
                <div className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold text-slateNavy shadow-sm backdrop-blur-md">
                  Mesh Replay • Zero Raw Video
                </div>
              </div>

              {/* Actions */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLiked((p) => ({ ...p, [post.id]: !p[post.id] }))}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-xs font-bold transition ${
                      isLiked
                        ? "bg-teal-50 text-vitalityTeal ring-1 ring-vitalityTeal/40"
                        : "glass-subtle text-slateGray hover:text-slateNavy"
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${isLiked ? "fill-vitalityTeal" : ""}`} />
                    <span className="tabular-nums">{post.kudos + (isLiked ? 1 : 0)} Kudos</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setOpenComments((p) => ({ ...p, [post.id]: !p[post.id] }))}
                    className="glass-subtle inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-xs font-bold text-slateGray hover:text-slateNavy"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span className="tabular-nums">{post.comments.length} Notes</span>
                  </button>
                </div>

                <SoftAzureButton
                  className="min-h-[44px] px-4 py-2 text-xs"
                  onClick={() => launchStudioWith(post.exercise, "challenge")}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Try This Workout
                </SoftAzureButton>
              </div>

              {openComments[post.id] && (
                <div className="mt-3 space-y-2 rounded-2xl bg-slate-50/90 p-3 text-xs">
                  {post.comments.length === 0 ? (
                    <span className="text-slateGray">No critique notes yet — add encouragement soon.</span>
                  ) : (
                    post.comments.map((c, idx) => (
                      <div key={idx}>
                        <strong className="text-slateNavy">{c.user}: </strong>
                        <span className="text-slateGray">{c.text}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </GlassCard>
          );
        })}
      </div>
    </div>
  );
}
