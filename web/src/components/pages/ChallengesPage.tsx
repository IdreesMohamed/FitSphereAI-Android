"use client";

import React from "react";
import { motion } from "framer-motion";
import { Award, CheckCircle2, Flame, Trophy } from "lucide-react";
import { useAppState, type ExerciseId } from "@/lib/appState";
import {
  GlassCard,
  OutlinedGlassButton,
  PrimaryGlowButton,
  StaggerGroup,
  StaggerItem,
} from "../shared/MotionPrimitives";

interface ChallengeItem {
  id: string;
  title: string;
  cadence: "Weekly" | "Monthly";
  exercise: ExerciseId;
  requirement: string;
  progress: number;
  goalLabel: string;
  badge: string;
  participants: string;
}

const CHALLENGES: ChallengeItem[] = [
  {
    id: "squat-100",
    title: "Perfect Form 100-Squat Challenge",
    cadence: "Weekly",
    exercise: "squats",
    requirement: "Min 90% Form Score · Knee <= 90°",
    progress: 72,
    goalLabel: "72 / 100 valid reps",
    badge: "Depth Master",
    participants: "2,410 athletes",
  },
  {
    id: "plank-3m",
    title: "Iron Plank 3-Min Hold",
    cadence: "Monthly",
    exercise: "planks",
    requirement: "Hip angle 165°–195° continuously",
    progress: 58,
    goalLabel: "105s / 180s cumulative",
    badge: "Core Anchor",
    participants: "1,890 athletes",
  },
  {
    id: "pushup-strict",
    title: "Zero-Flare 50 Push-up Sprint",
    cadence: "Weekly",
    exercise: "pushups",
    requirement: "Elbow flare <= 75° · Neutral spine",
    progress: 40,
    goalLabel: "20 / 50 valid reps",
    badge: "Clean Press",
    participants: "1,120 athletes",
  },
  {
    id: "pullup-strict",
    title: "Strict Hang Pull-Up Ladder",
    cadence: "Monthly",
    exercise: "pullups",
    requirement: "Elbow extension >= 160° · Zero kip",
    progress: 25,
    goalLabel: "5 / 20 strict reps",
    badge: "Vertical Precision",
    participants: "740 athletes",
  },
];

export function ChallengesPage() {
  const { joinedChallengeIds, toggleJoinChallenge, launchStudioWith } = useAppState();

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-vitalityTeal">
            Gamified Biomechanical Competitions
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slateNavy sm:text-3xl">
            Challenges
          </h1>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3.5 py-1.5 text-xs font-bold text-formWarn">
          <Trophy className="h-4 w-4" />
          Only Form-Gated Reps Count
        </span>
      </div>

      <StaggerGroup className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {CHALLENGES.map((ch) => {
          const joined = joinedChallengeIds.includes(ch.id);
          return (
            <StaggerItem key={ch.id}>
              <GlassCard strong className="flex h-full flex-col justify-between p-6">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                        ch.cadence === "Weekly"
                          ? "bg-azureWash text-azureDeep"
                          : "bg-teal-50 text-vitalityTeal"
                      }`}
                    >
                      {ch.cadence} Challenge
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slateGray">
                      <Flame className="h-3.5 w-3.5 text-formWarn" />
                      {ch.participants}
                    </span>
                  </div>

                  <h2 className="mt-3 text-lg font-extrabold text-slateNavy">{ch.title}</h2>
                  <p className="mt-1 text-xs text-slateGray">Entry Requirement: {ch.requirement}</p>

                  {/* Reward Badge */}
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-1.5 text-xs font-bold text-slateNavy border border-slate-200/80">
                    <Award className="h-4 w-4 text-vitalityTeal" />
                    Reward Badge: {ch.badge}
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-5 space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slateGray">{ch.goalLabel}</span>
                      <span className="tabular-nums text-vitalityTeal">{ch.progress}%</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${ch.progress}%` }}
                        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                        className="h-full rounded-full bg-brand-gradient"
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex gap-2.5">
                  {joined ? (
                    <>
                      <PrimaryGlowButton
                        className="flex-1 text-xs"
                        onClick={() => launchStudioWith(ch.exercise, "challenge")}
                      >
                        Record Valid Reps
                      </PrimaryGlowButton>
                      <OutlinedGlassButton
                        className="px-4 text-xs"
                        onClick={() => toggleJoinChallenge(ch.id)}
                      >
                        <CheckCircle2 className="h-4 w-4 text-vitalityTeal" />
                        Joined
                      </OutlinedGlassButton>
                    </>
                  ) : (
                    <PrimaryGlowButton
                      className="w-full text-xs"
                      onClick={() => toggleJoinChallenge(ch.id)}
                    >
                      Join Challenge
                    </PrimaryGlowButton>
                  )}
                </div>
              </GlassCard>
            </StaggerItem>
          );
        })}
      </StaggerGroup>
    </div>
  );
}
