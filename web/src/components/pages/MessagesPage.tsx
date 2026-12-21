"use client";

import React, { useState } from "react";
import { Bot, CheckCheck, Send, Sparkles } from "lucide-react";
import { useAppState } from "@/lib/appState";
import { FormScoreRing, GlassCard } from "../shared/MotionPrimitives";

interface ChatMessage {
  id: string;
  sender: "me" | "them";
  text: string;
  time: string;
  card?: {
    title: string;
    exercise: string;
    reps: string;
    score: number;
    note: string;
  };
}

interface Thread {
  id: string;
  name: string;
  role: string;
  initials: string;
  isAi?: boolean;
  unread?: number;
  messages: ChatMessage[];
}

const INITIAL_THREADS: Thread[] = [
  {
    id: "ai-coach",
    name: "FitSphere AI Coach",
    role: "Biomechanical Assistant",
    initials: "AI",
    isAi: true,
    unread: 1,
    messages: [
      {
        id: "m1",
        sender: "them",
        time: "09:14",
        text: "Good morning Maya! Your squat depth improved by 6° this week. Here is your verified Set 3 scorecard:",
        card: {
          title: "Kinematic Scorecard",
          exercise: "Air Squats • Set 3",
          reps: "15 / 15 Valid",
          score: 94,
          note: "Zero knee valgus spikes · 2.4% L/R asymmetry",
        },
      },
      {
        id: "m2",
        sender: "me",
        time: "09:16",
        text: "Thanks! Should I focus on push-up elbow flare or plank alignment today?",
      },
      {
        id: "m3",
        sender: "them",
        time: "09:16",
        text: "Start with 2 sets of Push-ups in Practice Mode keeping elbow-torso angle under 60°. Then finish with a 60s Plank hold.",
      },
    ],
  },
  {
    id: "elena",
    name: "Coach Elena Rivera",
    role: "Mobility Specialist",
    initials: "ER",
    messages: [
      {
        id: "e1",
        sender: "them",
        time: "Yesterday",
        text: "I reviewed your anonymized skeletal replay — your ankle dorsiflexion drill is clearly paying off!",
      },
      {
        id: "e2",
        sender: "me",
        time: "Yesterday",
        text: "Appreciate the note! My hips feel much calmer in the bottom position.",
      },
    ],
  },
  {
    id: "marcus",
    name: "Marcus Chen",
    role: "Iron Guild Partner",
    initials: "MC",
    messages: [
      {
        id: "mc1",
        sender: "them",
        time: "Tue",
        text: "Ready for the Perfect Form 100-Squat Challenge? Only reps above 90° count!",
        card: {
          title: "Challenge Invite",
          exercise: "Squats • Strict Depth",
          reps: "100 Reps Goal",
          score: 91,
          note: "Ranked by Form Score (%) + Consistency",
        },
      },
    ],
  },
];

export function MessagesPage() {
  const { launchStudioWith } = useAppState();
  const [threads, setThreads] = useState<Thread[]>(INITIAL_THREADS);
  const [activeId, setActiveId] = useState<string>("ai-coach");
  const [draft, setDraft] = useState("");

  const active = threads.find((t) => t.id === activeId) ?? threads[0];

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = draft.trim();
    if (!txt) return;
    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setThreads((prev) =>
      prev.map((t) =>
        t.id === active.id
          ? {
              ...t,
              messages: [
                ...t.messages,
                { id: `msg-${Date.now()}`, sender: "me", text: txt, time: now },
                ...(t.isAi
                  ? [
                      {
                        id: `ai-${Date.now() + 1}`,
                        sender: "them" as const,
                        text: "Logged! I've queued a gentle form check cue for your next AI Studio session.",
                        time: now,
                      },
                    ]
                  : []),
              ],
            }
          : t
      )
    );
    setDraft("");
  };

  return (
    <div className="space-y-4 pb-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-vitalityTeal">
          Direct &amp; AI Coach Messaging
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slateNavy sm:text-3xl">
          Messages
        </h1>
      </div>

      <GlassCard strong className="grid min-h-[540px] grid-cols-1 overflow-hidden md:grid-cols-12">
        {/* Conversation List */}
        <div className="border-b border-slate-200/80 bg-slate-50/60 p-3 md:col-span-4 md:border-b-0 md:border-r">
          <div className="mb-2 px-2 text-[11px] font-bold uppercase tracking-wider text-slateGray">
            Inbox &amp; Assistant
          </div>
          <div className="space-y-1.5">
            {threads.map((t) => {
              const selected = t.id === active.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveId(t.id)}
                  className={`flex min-h-[64px] w-full items-center gap-3 rounded-2xl p-3 text-left transition ${
                    selected
                      ? "bg-white shadow-sm ring-1 ring-vitalityTeal/30"
                      : "hover:bg-white/70"
                  }`}
                >
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xs font-extrabold ${
                      t.isAi
                        ? "bg-brand-gradient text-white shadow-sm"
                        : "bg-azureWash text-azureDeep"
                    }`}
                  >
                    {t.isAi ? <Bot className="h-5 w-5" /> : t.initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold text-slateNavy">{t.name}</span>
                      {t.unread && (
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-vitalityTeal text-[10px] font-bold text-white">
                          {t.unread}
                        </span>
                      )}
                    </div>
                    <div className="truncate text-xs text-slateGray">{t.role}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Chat Thread */}
        <div className="flex flex-col md:col-span-8">
          <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-3.5">
            <div className="flex items-center gap-3">
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl text-xs font-bold ${active.isAi ? "bg-brand-gradient text-white" : "bg-azureWash text-azureDeep"}`}>
                {active.isAi ? <Sparkles className="h-4 w-4" /> : active.initials}
              </div>
              <div>
                <div className="text-sm font-bold text-slateNavy">{active.name}</div>
                <div className="text-[11px] font-medium text-vitalityTeal">
                  {active.isAi ? "Online • Zero video shared" : active.role}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => launchStudioWith("squats", "practice")}
              className="rounded-full bg-azureWash px-3.5 py-2 text-xs font-bold text-azureDeep hover:bg-sky-200/70"
            >
              Open Studio
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-5">
            {active.messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.sender === "me" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.sender === "me"
                      ? "bg-brand-gradient text-white shadow-sm"
                      : "border border-slate-200/80 bg-white text-slateNavy shadow-sm"
                  }`}
                >
                  <p className="m-0">{m.text}</p>
                  {m.card && (
                    <div className="mt-3 flex items-center gap-4 rounded-2xl border border-teal-100 bg-slate-50/90 p-3 text-slateNavy">
                      <FormScoreRing score={m.card.score} size={64} strokeWidth={6} label="Score" sublabel="%" palette="tealAzure" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-vitalityTeal">
                          {m.card.title}
                        </div>
                        <div className="text-xs font-extrabold">{m.card.exercise}</div>
                        <div className="tabular-nums text-[11px] font-semibold text-azureSky">{m.card.reps}</div>
                        <div className="text-[10px] text-slateGray">{m.card.note}</div>
                      </div>
                    </div>
                  )}
                </div>
                <span className="mt-1 inline-flex items-center gap-1 px-1 text-[10px] text-slateGray">
                  {m.time}
                  {m.sender === "me" && <CheckCheck className="h-3 w-3 text-vitalityTeal" />}
                </span>
              </div>
            ))}
          </div>

          <form onSubmit={handleSend} className="flex items-center gap-2.5 border-t border-slate-200/80 bg-white/70 p-3.5">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ask AI Coach or share a set summary..."
              className="min-h-[48px] flex-1 rounded-full border border-slate-200 bg-white px-4 text-sm text-slateNavy placeholder:text-slate-400 focus:border-vitalityTeal focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-white shadow-teal-glow transition hover:shadow-teal-glow-lg"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </GlassCard>
    </div>
  );
}
