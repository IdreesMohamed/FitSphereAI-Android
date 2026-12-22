"use client";

import React from "react";
import {
  Activity,
  ArrowRight,
  Award,
  CheckCircle2,
  Flame,
  Play,
  Sparkles,
  Target,
} from "lucide-react";
import { useAppState } from "@/lib/appState";
import { EXERCISE_SPECS, PASTEL_CATEGORIES } from "@/lib/exercises";
import {
  BipaBadge,
  FormScoreRing,
  GlassCard,
  PrimaryGlowButton,
  SoftAzureButton,
  StaggerGroup,
  StaggerItem,
} from "../shared/MotionPrimitives";
import { SkeletonCanvas } from "../shared/SkeletonCanvas";
import { DailyTasksSection } from "../DailyTasksSection";

const DAILY_DRILLS = [
  {
    id: "ankle-mob",
    title: "Banded Ankle Dorsiflexion",
    duration: "2 × 45 sec",
    target: "Addresses 12° squat depth deficit",
    severity: "Warning",
    exercise: "squats" as const,
  },
  {
    id: "glute-med",
    title: "Glute Medius Activation Walk",
    duration: "3 × 12 steps",
    target: "Reduces medial knee valgus drift",
    severity: "Priority",
    exercise: "squats" as const,
  },
  {
    id: "scap-push",
    title: "Scapular Push-Up Control",
    duration: "2 × 10 reps",
    target: "Prevents > 75° elbow flare on press",
    severity: "Maintenance",
    exercise: "pushups" as const,
  },
];

export function HomePage() {
  const { user, selectedExercise, launchStudioWith, setPage, highContrastSkeleton } = useAppState();
  const lastEx = EXERCISE_SPECS[selectedExercise];

  return (
    <div className="space-y-6 pb-8">
      {/* Greeting Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-vitalityTeal">
            Personalized Command Center
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slateNavy sm:text-3xl">
            Welcome back, {user.name.split(" ")[0]}
          </h1>
          <p className="mt-0.5 text-sm text-slateGray">
            Calm posture check-in ready • Zero cloud video retained
          </p>
        </div>
        <BipaBadge label="RAM Ephemeral Protection Active" />
      </div>

      {/* Top Row: Readiness Gauge Ring + Quick Launch AI Studio Hero Card */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Daily Readiness & Mobility Gauge */}
        <GlassCard strong className="flex flex-col items-center justify-between p-6 text-center lg:col-span-4">
          <div className="w-full text-left">
            <span className="text-xs font-bold uppercase tracking-wider text-slateGray">
              Daily Readiness
            </span>
            <h2 className="text-base font-bold text-slateNavy">Mobility &amp; Form Score</h2>
          </div>

          <div className="my-4">
            <FormScoreRing
              score={user.readinessScore}
              size={168}
              strokeWidth={13}
              label="Readiness"
              sublabel="Optimal"
              palette="tealAzure"
            />
          </div>

          <div className="w-full space-y-2">
            <div className="rounded-xl bg-teal-50/90 px-3 py-2 text-xs font-semibold text-vitalityTeal">
              Prime window for lower-body &amp; core technique sets
            </div>
            <button
              type="button"
              onClick={() => setPage("profile")}
              className="text-xs font-semibold text-azureSky hover:underline"
            >
              Open Kinematic Passport →
            </button>
          </div>
        </GlassCard>

        {/* Quick Launch AI Studio Hero Card */}
        <GlassCard strong className="grid grid-cols-1 items-center gap-5 overflow-hidden p-5 sm:grid-cols-12 sm:p-6 lg:col-span-8">
          <div className="space-y-4 sm:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-azureWash px-3 py-1 text-[11px] font-bold text-azureDeep">
              <Sparkles className="h-3.5 w-3.5" />
              Last Session Shortcut • {lastEx.name}
            </span>
            <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-slateNavy">
              Quick Launch AI Studio
            </h2>
            <p className="text-sm leading-relaxed text-slateGray">
              Resume your <strong className="text-slateNavy">{lastEx.name}</strong> module with real-time Teal/Emerald skeleton tracking, dynamic degree pills, and gentle voice guidance.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <PrimaryGlowButton onClick={() => launchStudioWith(selectedExercise, "practice")}>
                <Play className="h-4 w-4 fill-current" />
                Launch {lastEx.name}
              </PrimaryGlowButton>
              <SoftAzureButton onClick={() => launchStudioWith(selectedExercise, "challenge")}>
                <Target className="h-4 w-4" />
                Set Challenge Mode
              </SoftAzureButton>
            </div>
          </div>

          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-slate-200/80 sm:col-span-5">
            <SkeletonCanvas
              exercise={selectedExercise}
              playing
              compact
              showPills={false}
              highContrast={highContrastSkeleton}
              label={`Preview of ${lastEx.name} motion coaching`}
            />
            <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between rounded-xl bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-slateNavy shadow-sm backdrop-blur-md">
              <span>{lastEx.category}</span>
              <span className="text-formPass">60 FPS</span>
            </div>
          </div>
        </GlassCard>
      </div>

      {/* Activity Summary Bar */}
      <StaggerGroup className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          {
            label: "Reps Completed Today",
            value: "84",
            sub: "Goal: 100 clean reps",
            icon: Activity,
            tint: "bg-teal-50 text-vitalityTeal",
          },
          {
            label: "Consistency Streak",
            value: `${user.streakDays} Days`,
            sub: "Personal best: 24 days",
            icon: Flame,
            tint: "bg-amber-50 text-formWarn",
          },
          {
            label: "Form Accuracy Average",
            value: `${user.avgFormScore.toFixed(1)}%`,
            sub: "+2.4% vs last week",
            icon: Award,
            tint: "bg-azureWash text-azureDeep",
          },
        ].map((item) => (
          <StaggerItem key={item.label}>
            <GlassCard className="flex items-center gap-4 p-5">
              <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${item.tint}`}>
                <item.icon className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-medium text-slateGray">{item.label}</div>
                <div className="tabular-nums text-2xl font-extrabold text-slateNavy">{item.value}</div>
                <div className="text-[11px] font-semibold text-vitalityTeal">{item.sub}</div>
              </div>
            </GlassCard>
          </StaggerItem>
        ))}
      </StaggerGroup>

      {/* Today's Task — Daily Fitness Challenges & Brain Games */}
      <DailyTasksSection />

      {/* Recommended Daily Corrective Movement Drills */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slateNavy">Recommended Corrective Drills</h2>
            <p className="text-xs text-slateGray">Tailored from recent ankle dorsiflexion and knee valgus detections</p>
          </div>
          <button
            type="button"
            onClick={() => setPage("challenges")}
            className="text-xs font-semibold text-azureSky hover:underline"
          >
            View Challenges →
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {DAILY_DRILLS.map((drill) => (
            <GlassCard key={drill.id} className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      drill.severity === "Priority"
                        ? "bg-red-50 text-formError"
                        : drill.severity === "Warning"
                        ? "bg-amber-50 text-formWarn"
                        : "bg-emerald-50 text-formPass"
                    }`}
                  >
                    {drill.severity}
                  </span>
                  <span className="tabular-nums text-xs font-semibold text-slateGray">{drill.duration}</span>
                </div>
                <h3 className="mt-3 text-sm font-bold text-slateNavy">{drill.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slateGray">{drill.target}</p>
              </div>
              <button
                type="button"
                onClick={() => launchStudioWith(drill.exercise, "practice")}
                className="mt-4 inline-flex min-h-[44px] items-center justify-between rounded-xl bg-slate-50 px-3.5 text-xs font-bold text-vitalityTeal transition hover:bg-teal-50"
              >
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" />
                  Start Guided Drill
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </GlassCard>
          ))}
        </div>
      {/* Soft Pastel Exercise Categories (FormCoach-Inspired) */}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slateNavy">Browse by Focus</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { ...PASTEL_CATEGORIES.pushArms, sub: "Push-ups & Pull-ups", ex: "pushups" as const },
            { ...PASTEL_CATEGORIES.squatsLegs, sub: "Air Squats & Depth", ex: "squats" as const },
            { ...PASTEL_CATEGORIES.core, sub: "Planks & Crunches", ex: "planks" as const },
            { ...PASTEL_CATEGORIES.mobilityHips, sub: "Ankle & Hip Flow", ex: "squats" as const },
            { ...PASTEL_CATEGORIES.cardioHiit, sub: "Jumping Jacks", ex: "jumpingJacks" as const },
          ].map((cat) => (
            <button
              key={cat.label}
              type="button"
              onClick={() => launchStudioWith(cat.ex, "practice")}
              className="flex min-h-[84px] flex-col justify-between rounded-2xl border border-white/80 p-4 text-left shadow-glass-card transition hover:-translate-y-0.5 hover:shadow-glass-soft"
              style={{ backgroundColor: cat.bg, color: cat.text }}
            >
              <span className="text-sm font-extrabold">{cat.label}</span>
              <span className="text-[11px] font-medium opacity-80">{cat.sub}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
