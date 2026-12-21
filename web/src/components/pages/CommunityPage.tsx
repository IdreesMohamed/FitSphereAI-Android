"use client";

import React, { useState } from "react";
import { ArrowRight, Play, Sliders, Users } from "lucide-react";
import { useAppState, type ExerciseId } from "@/lib/appState";
import { GlassCard, SoftAzureButton } from "../shared/MotionPrimitives";

const HUBS = [
  { id: "calisthenics", name: "Calisthenics Form", members: "8.4k", desc: "Strict pull-ups, hollow-body planks, and scapular control." },
  { id: "powerlifting", name: "Powerlifting Mobility", members: "6.1k", desc: "Ankle dorsiflexion, squat depth tolerance, and hip hinge symmetry." },
  { id: "rehab", name: "Rehab & Recovery", members: "4.9k", desc: "Low-impact joint-friendly thresholds and physical therapy templates." },
];

const TEMPLATES: Array<{
  id: string;
  hub: string;
  title: string;
  author: string;
  exercise: ExerciseId;
  fsmRule: string;
  sets: string;
}> = [
  {
    id: "t1",
    hub: "powerlifting",
    title: "Pause Squat Depth Protocol",
    author: "Coach Elena",
    exercise: "squats",
    fsmRule: "Knee <= 88° · 1.5s Bottom Pause",
    sets: "4 × 8 reps",
  },
  {
    id: "t2",
    hub: "calisthenics",
    title: "Strict Dead-Hang Pull-Up Builder",
    author: "Liam O'Connor",
    exercise: "pullups",
    fsmRule: "Elbow >= 165° bottom · Zero Kip",
    sets: "5 × 5 reps",
  },
  {
    id: "t3",
    hub: "rehab",
    title: "Gentle Core & Neck-Safe Crunches",
    author: "Dr. Priya Nair",
    exercise: "crunches",
    fsmRule: "Trunk delta >= 25° · Low cervical drift",
    sets: "3 × 12 reps",
  },
  {
    id: "t4",
    hub: "calisthenics",
    title: "Aligned Isometric Plank Ladder",
    author: "Marcus Chen",
    exercise: "planks",
    fsmRule: "Hip line 170°–190° strict window",
    sets: "3 × 60 sec",
  },
];

export function CommunityPage() {
  const { launchStudioWith } = useAppState();
  const [selectedHub, setSelectedHub] = useState<string>("all");

  const visibleTemplates =
    selectedHub === "all" ? TEMPLATES : TEMPLATES.filter((t) => t.hub === selectedHub);

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-vitalityTeal">
          Guilds, Clubs &amp; Shared Rulesets
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slateNavy sm:text-3xl">
          Community Hubs
        </h1>
      </div>

      {/* Topic-based Fitness Hubs */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {HUBS.map((hub) => {
          const active = selectedHub === hub.id;
          return (
            <button
              key={hub.id}
              type="button"
              onClick={() => setSelectedHub(active ? "all" : hub.id)}
              className={`glass-card flex flex-col justify-between rounded-2xl p-5 text-left transition ${
                active ? "border-vitalityTeal ring-2 ring-vitalityTeal/20 bg-white" : "hover:border-vitalityTeal/40"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-vitalityTeal">
                    <Users className="h-5 w-5" />
                  </span>
                  <span className="tabular-nums rounded-full bg-azureWash px-2.5 py-0.5 text-[11px] font-bold text-azureDeep">
                    {hub.members} members
                  </span>
                </div>
                <h2 className="mt-3 text-base font-bold text-slateNavy">{hub.name}</h2>
                <p className="mt-1 text-xs leading-relaxed text-slateGray">{hub.desc}</p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-vitalityTeal">
                {active ? "Showing hub templates" : "Filter templates"} <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Community Templates & Custom FSM Rule-Sets */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slateNavy">Shared Templates &amp; Custom FSM Rules</h2>
          {selectedHub !== "all" && (
            <button
              type="button"
              onClick={() => setSelectedHub("all")}
              className="text-xs font-semibold text-azureSky hover:underline"
            >
              Clear filter
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleTemplates.map((tpl) => (
            <GlassCard key={tpl.id} strong className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slateGray">by {tpl.author}</span>
                  <span className="tabular-nums font-bold text-slateNavy">{tpl.sets}</span>
                </div>
                <h3 className="mt-2 text-base font-bold text-slateNavy">{tpl.title}</h3>
                <div className="mt-3 inline-flex items-center gap-2 rounded-xl border border-teal-100 bg-teal-50/70 px-3 py-1.5 text-xs font-semibold text-vitalityTeal">
                  <Sliders className="h-3.5 w-3.5" />
                  FSM Rule: {tpl.fsmRule}
                </div>
              </div>
              <div className="mt-4">
                <SoftAzureButton
                  className="w-full text-xs"
                  onClick={() => launchStudioWith(tpl.exercise, "challenge")}
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Load Ruleset in AI Studio
                </SoftAzureButton>
              </div>
            </GlassCard>
          ))}
        </div>
      </section>
    </div>
  );
}
