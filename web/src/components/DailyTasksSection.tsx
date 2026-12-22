"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  Brain,
  CheckCircle2,
  Crown,
  Flame,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import { useAppState } from "@/lib/appState";
import { platformApi, type ApiDailyTasksSummary } from "@/lib/api";
import { GlassCard, OutlinedGlassButton, PrimaryGlowButton } from "./shared/MotionPrimitives";

// 4×4 Fitness Zip Puzzle: Guaranteed Hamiltonian path visiting 1 -> 2 -> 3 -> 4 -> 5
// Valid serpentine path: 0->1->2->3->7->6->5->4->8->9->10->11->15->14->13->12
const ZIP_CHECKPOINTS: Record<number, number> = {
  0: 1,
  7: 2,
  4: 3,
  11: 4,
  12: 5,
};

const QUIZ_QUESTIONS = [
  {
    q: "For a strict Air Squat peak depth in FitSphere AI, what knee angle is targeted?",
    opts: ["<= 90° ± 12°", "130° ± 10°", "155° ± 5°", "180° locked"],
    ans: 0,
    exp: "Optimal parallel/below-parallel squat depth reaches ~90° knee flexion.",
  },
  {
    q: "Which push-up elbow-to-torso angle triggers an 'Elbow Flare' warning?",
    opts: ["35°", "45°", "60°", "> 75°"],
    ans: 3,
    exp: "Keeping elbows tucked around 45° protects the shoulder joint; > 75° flags flare.",
  },
  {
    q: "What hip angle window counts as aligned during a static Plank hold?",
    opts: ["120° – 140°", "165° – 195°", "205° – 225°", "90° – 110°"],
    ans: 1,
    exp: "< 165° indicates piking hips and > 195° indicates a sagging core.",
  },
];

const ID_QUESTIONS = [
  {
    clue: "Landmarks: Wrist (15/16) above Shoulder (11/12) · Error: Kipping velocity",
    opts: ["Squats", "Pull-ups", "Crunches", "Planks"],
    ans: 1,
  },
  {
    clue: "Static isometric hold · Error: Piking Hips (< 165°) or Sagging Core (> 195°)",
    opts: ["Jumping Jacks", "Push-ups", "Planks", "Squats"],
    ans: 2,
  },
];

const CORRECT_SEQUENCE = [
  "Light Cardio Warm-Up (Jumping Jacks)",
  "Dynamic Mobility (Ankle Dorsiflexion)",
  "Primary Strength Set (Air Squats)",
  "Core Stability Finisher (Plank Hold)",
];

const INITIAL_SHUFFLED = [
  "Core Stability Finisher (Plank Hold)",
  "Primary Strength Set (Air Squats)",
  "Light Cardio Warm-Up (Jumping Jacks)",
  "Dynamic Mobility (Ankle Dorsiflexion)",
];

export function DailyTasksSection() {
  const { user, refreshUser } = useAppState();
  const [summary, setSummary] = useState<ApiDailyTasksSummary | null>(null);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    try {
      const data = await platformApi.getDailyTasks(user.userId);
      setSummary(data);
    } catch {
      // Fallback UI stays clean if backend offline
    }
  }, [user.userId]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const markComplete = async (taskId: string) => {
    try {
      const res = await platformApi.completeDailyTask(taskId, user.userId);
      setSummary(res.summary);
      await refreshUser();
      setToast(
        res.already_completed
          ? "Completed again! (Daily XP already awarded today.)"
          : `Awesome! +${res.awarded_points} XP added to your daily points!`
      );
      setTimeout(() => setToast(null), 3500);
    } catch {
      setToast("Could not record completion — check backend connection.");
      setTimeout(() => setToast(null), 3000);
    }
  };

  const tasks = summary?.tasks ?? [
    { task_id: "zip-path", title: "Fitness Zip Path", points: 40, type: "puzzle", completed: false },
    { task_id: "n-queens", title: "Coach 4-Queens Balance", points: 50, type: "puzzle", completed: false },
    { task_id: "daily-quiz", title: "Daily Biomechanics Quiz", points: 30, type: "quiz", completed: false },
    { task_id: "exercise-id", title: "Exercise ID Challenge", points: 35, type: "identification", completed: false },
    { task_id: "seq-puzzle", title: "Workout Sequence Puzzle", points: 35, type: "sequence", completed: false },
  ];

  const completedCount = summary?.completed_count ?? 0;
  const totalTasks = summary?.total_tasks ?? tasks.length;
  const totalPoints = summary?.total_points ?? user.dailyPoints;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-vitalityTeal">
            <Brain className="h-3.5 w-3.5" />
            Daily Brain &amp; Movement Games
          </p>
          <h2 className="mt-0.5 text-xl font-extrabold tracking-tight text-slateNavy">
            Today&apos;s Task
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3.5 py-1.5 text-xs font-extrabold text-formWarn tabular-nums">
            <Zap className="h-3.5 w-3.5 fill-formWarn" />
            {totalPoints} XP
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3.5 py-1.5 text-xs font-bold text-vitalityTeal tabular-nums">
            <Trophy className="h-3.5 w-3.5" />
            {completedCount} / {totalTasks} Done
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-azureWash px-3 py-1.5 text-xs font-bold text-azureDeep">
            <Flame className="h-3.5 w-3.5" />
            {summary?.date ?? "Today"}
          </span>
        </div>
      </div>

      {toast && (
        <div role="status" className="rounded-2xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-bold text-vitalityTeal">
          {toast}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        {tasks.map((task) => (
          <GlassCard
            key={task.task_id}
            strong
            className={`flex flex-col justify-between p-4 transition hover:-translate-y-0.5 ${
              task.completed ? "border-emerald-200 bg-emerald-50/50" : "hover:border-vitalityTeal/40"
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase text-slateGray border border-slate-200/70">
                  {task.type}
                </span>
                <span className="tabular-nums text-[11px] font-extrabold text-formWarn">
                  +{task.points} XP
                </span>
              </div>
              <h3 className="mt-2.5 text-sm font-extrabold text-slateNavy">{task.title}</h3>
            </div>

            <button
              type="button"
              onClick={() => setActiveTaskId(task.task_id)}
              className={`mt-3 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition ${
                task.completed
                  ? "bg-emerald-100/80 text-formPass hover:bg-emerald-100"
                  : "bg-brand-gradient text-white shadow-sm hover:shadow-teal-glow"
              }`}
            >
              {task.completed ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Play Again
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" /> Play Now
                </>
              )}
            </button>
          </GlassCard>
        ))}
      </div>

      {/* Interactive Game Modal */}
      <AnimatePresence>
        {activeTaskId && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm"
            onClick={() => setActiveTaskId(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="glass-card-strong relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setActiveTaskId(null)}
                aria-label="Close game"
                className="glass-subtle absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full text-slateGray"
              >
                <X className="h-4 w-4" />
              </button>

              {activeTaskId === "zip-path" && (
                <FitnessZipGame onWin={() => void markComplete("zip-path")} />
              )}
              {activeTaskId === "n-queens" && (
                <QueensBalanceGame onWin={() => void markComplete("n-queens")} />
              )}
              {activeTaskId === "daily-quiz" && (
                <DailyQuizGame onWin={() => void markComplete("daily-quiz")} />
              )}
              {activeTaskId === "exercise-id" && (
                <ExerciseIdGame onWin={() => void markComplete("exercise-id")} />
              )}
              {activeTaskId === "seq-puzzle" && (
                <SequencePuzzleGame onWin={() => void markComplete("seq-puzzle")} />
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}

/** LinkedIn Zip-inspired 4x4 path puzzle */
function FitnessZipGame({ onWin }: { onWin: () => void }) {
  const [path, setPath] = useState<number[]>([0]);
  const [won, setWon] = useState(false);

  const isAdjacent = (a: number, b: number) => {
    const ar = Math.floor(a / 4), ac = a % 4;
    const br = Math.floor(b / 4), bc = b % 4;
    return Math.abs(ar - br) + Math.abs(ac - bc) === 1;
  };

  const nextCheckpointNeeded = () => {
    let maxSeen = 1;
    for (const idx of path) {
      if (ZIP_CHECKPOINTS[idx] && ZIP_CHECKPOINTS[idx] > maxSeen) maxSeen = ZIP_CHECKPOINTS[idx];
    }
    return maxSeen + 1;
  };

  const handleCell = (idx: number) => {
    if (won) return;
    const existingPos = path.indexOf(idx);
    if (existingPos !== -1) {
      // Backtrack cleanly
      setPath(path.slice(0, existingPos + 1));
      return;
    }
    const last = path[path.length - 1];
    if (!isAdjacent(last, idx)) return;
    const cp = ZIP_CHECKPOINTS[idx];
    if (cp && cp !== nextCheckpointNeeded()) return;

    const next = [...path, idx];
    setPath(next);
    if (next.length === 16 && cp === 5) {
      setWon(true);
      onWin();
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-extrabold text-slateNavy">Fitness Zip Path</h3>
        <p className="text-xs text-slateGray">
          Connect <strong>1 → 2 → 3 → 4 → 5</strong> by tapping adjacent tiles and visiting <strong>all 16 squares</strong>. Tap a visited square to backtrack.
        </p>
      </div>

      <div className="mx-auto grid max-w-[280px] grid-cols-4 gap-2">
        {Array.from({ length: 16 }).map((_, idx) => {
          const order = path.indexOf(idx);
          const inPath = order !== -1;
          const cp = ZIP_CHECKPOINTS[idx];
          const isHead = order === path.length - 1;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleCell(idx)}
              className={`relative flex aspect-square items-center justify-center rounded-2xl border text-base font-extrabold tabular-nums transition ${
                isHead
                  ? "border-vitalityTeal bg-brand-gradient text-white shadow-teal-glow"
                  : inPath
                  ? "border-teal-300 bg-teal-50 text-vitalityTeal"
                  : "border-slate-200 bg-white text-slateNavy hover:border-vitalityTeal/50"
              }`}
            >
              {cp ?? (inPath ? "·" : "")}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-xs">
        <span className="tabular-nums font-semibold text-slateGray">Visited: {path.length} / 16</span>
        <OutlinedGlassButton
          className="min-h-[38px] px-4 py-1 text-xs"
          onClick={() => {
            setPath([0]);
            setWon(false);
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </OutlinedGlassButton>
      </div>

      {won && (
        <div className="rounded-xl bg-emerald-50 p-3 text-center text-xs font-extrabold text-formPass">
          Circuit complete! +40 XP earned.
        </div>
      )}
    </div>
  );
}

/** LinkedIn Queens / N-Queens-inspired 4x4 balance puzzle */
function QueensBalanceGame({ onWin }: { onWin: () => void }) {
  const [placed, setPlaced] = useState<number[]>([]);
  const [won, setWon] = useState(false);

  const hasConflict = (a: number, b: number) => {
    if (a === b) return false;
    const ar = Math.floor(a / 4), ac = a % 4;
    const br = Math.floor(b / 4), bc = b % 4;
    return ar === br || ac === bc || Math.abs(ar - br) === Math.abs(ac - bc);
  };

  const toggle = (idx: number) => {
    if (won) return;
    const next = placed.includes(idx)
      ? placed.filter((x) => x !== idx)
      : placed.length < 4
      ? [...placed, idx]
      : placed;
    setPlaced(next);

    if (next.length === 4) {
      let ok = true;
      for (let i = 0; i < next.length; i++) {
        for (let j = i + 1; j < next.length; j++) {
          if (hasConflict(next[i], next[j])) ok = false;
        }
      }
      if (ok) {
        setWon(true);
        onWin();
      }
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-extrabold text-slateNavy">Coach 4-Queens Balance</h3>
        <p className="text-xs text-slateGray">
          Place <strong>4 Trainers (Crowns)</strong> on the 4×4 mat so none share the same row, column, or diagonal.
        </p>
      </div>

      <div className="mx-auto grid max-w-[280px] grid-cols-4 gap-2">
        {Array.from({ length: 16 }).map((_, idx) => {
          const active = placed.includes(idx);
          const conflict = active && placed.some((other) => hasConflict(idx, other));
          return (
            <button
              key={idx}
              type="button"
              onClick={() => toggle(idx)}
              className={`flex aspect-square items-center justify-center rounded-2xl border transition ${
                conflict
                  ? "border-formError bg-red-50 text-formError"
                  : active
                  ? "border-vitalityTeal bg-teal-50 text-vitalityTeal shadow-sm"
                  : "border-slate-200 bg-white hover:border-vitalityTeal/50"
              }`}
            >
              {active && <Crown className="h-6 w-6" />}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-xs">
        <span className="tabular-nums font-semibold text-slateGray">Placed: {placed.length} / 4</span>
        <OutlinedGlassButton
          className="min-h-[38px] px-4 py-1 text-xs"
          onClick={() => {
            setPlaced([]);
            setWon(false);
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </OutlinedGlassButton>
      </div>

      {won && (
        <div className="rounded-xl bg-emerald-50 p-3 text-center text-xs font-extrabold text-formPass">
          Perfect balance! +50 XP earned.
        </div>
      )}
    </div>
  );
}

/** Daily Biomechanics Quiz */
function DailyQuizGame({ onWin }: { onWin: () => void }) {
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);

  const q = QUIZ_QUESTIONS[step];

  const choose = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    if (i === q.ans) setCorrectCount((c) => c + 1);
  };

  const next = () => {
    if (step + 1 >= QUIZ_QUESTIONS.length) {
      setFinished(true);
      onWin();
    } else {
      setStep((s) => s + 1);
      setPicked(null);
    }
  };

  if (finished) {
    return (
      <div className="space-y-3 py-4 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-formPass" />
        <h3 className="text-lg font-extrabold text-slateNavy">Quiz Complete!</h3>
        <p className="text-sm text-slateGray">
          You scored <strong>{correctCount} / {QUIZ_QUESTIONS.length}</strong> · +30 XP earned.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <span className="text-[11px] font-bold uppercase text-vitalityTeal">
          Question {step + 1} of {QUIZ_QUESTIONS.length}
        </span>
        <h3 className="mt-1 text-base font-extrabold text-slateNavy">{q.q}</h3>
      </div>

      <div className="space-y-2">
        {q.opts.map((opt, i) => {
          const isAns = i === q.ans;
          const isPicked = picked === i;
          return (
            <button
              key={opt}
              type="button"
              onClick={() => choose(i)}
              className={`min-h-[46px] w-full rounded-xl border px-4 text-left text-sm font-semibold transition ${
                picked === null
                  ? "border-slate-200 bg-white text-slateNavy hover:border-vitalityTeal"
                  : isAns
                  ? "border-formPass bg-emerald-50 text-formPass"
                  : isPicked
                  ? "border-formError bg-red-50 text-formError"
                  : "border-slate-200 bg-slate-50 text-slateGray"
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>

      {picked !== null && (
        <div className="space-y-3">
          <p className="rounded-xl bg-teal-50 p-3 text-xs text-slateNavy">{q.exp}</p>
          <PrimaryGlowButton onClick={next} className="w-full min-h-[44px] py-2 text-xs">
            {step + 1 >= QUIZ_QUESTIONS.length ? "Finish & Claim +30 XP" : "Next Question"}
          </PrimaryGlowButton>
        </div>
      )}
    </div>
  );
}

/** Exercise Identification Challenge */
function ExerciseIdGame({ onWin }: { onWin: () => void }) {
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);

  const item = ID_QUESTIONS[idx];

  const handleNext = () => {
    if (idx + 1 >= ID_QUESTIONS.length) {
      setDone(true);
      onWin();
    } else {
      setIdx((x) => x + 1);
      setPicked(null);
    }
  };

  if (done) {
    return (
      <div className="space-y-3 py-4 text-center">
        <Trophy className="mx-auto h-12 w-12 text-formWarn" />
        <h3 className="text-lg font-extrabold text-slateNavy">Sharp Eye!</h3>
        <p className="text-sm text-slateGray">All exercises identified · +35 XP earned.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <span className="text-[11px] font-bold uppercase text-azureSky">
          Clue {idx + 1} / {ID_QUESTIONS.length}
        </span>
        <h3 className="mt-1 text-base font-extrabold text-slateNavy">Identify the Exercise</h3>
        <div className="mt-2 rounded-xl border border-sky-200 bg-azureWash/60 p-3.5 text-xs font-semibold text-azureDeep">
          {item.clue}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {item.opts.map((opt, i) => (
          <button
            key={opt}
            type="button"
            onClick={() => setPicked(i)}
            className={`min-h-[48px] rounded-xl border text-sm font-bold transition ${
              picked === null
                ? "border-slate-200 bg-white text-slateNavy hover:border-vitalityTeal"
                : i === item.ans
                ? "border-formPass bg-emerald-50 text-formPass"
                : picked === i
                ? "border-formError bg-red-50 text-formError"
                : "border-slate-200 bg-slate-50 text-slateGray"
            }`}
          >
            {opt}
          </button>
        ))}
      </div>

      {picked !== null && (
        <PrimaryGlowButton onClick={handleNext} className="w-full min-h-[44px] py-2 text-xs">
          {idx + 1 >= ID_QUESTIONS.length ? "Complete & Claim +35 XP" : "Next Clue"}
        </PrimaryGlowButton>
      )}
    </div>
  );
}

/** Exercise Sequence Ordering Puzzle */
function SequencePuzzleGame({ onWin }: { onWin: () => void }) {
  const [items, setItems] = useState<string[]>(INITIAL_SHUFFLED);
  const [checked, setChecked] = useState(false);
  const [won, setWon] = useState(false);

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    const copy = [...items];
    [copy[i], copy[j]] = [copy[j], copy[i]];
    setItems(copy);
    setChecked(false);
  };

  const checkOrder = () => {
    setChecked(true);
    const ok = items.every((val, i) => val === CORRECT_SEQUENCE[i]);
    if (ok) {
      setWon(true);
      onWin();
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-extrabold text-slateNavy">Workout Sequence Puzzle</h3>
        <p className="text-xs text-slateGray">
          Reorder the blocks into the safest biomechanical session order (Warm-Up → Cooldown/Finisher).
        </p>
      </div>

      <div className="space-y-2">
        {items.map((label, i) => {
          const rightSpot = checked && label === CORRECT_SEQUENCE[i];
          return (
            <div
              key={label}
              className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-xs font-bold ${
                rightSpot
                  ? "border-formPass bg-emerald-50 text-formPass"
                  : checked
                  ? "border-amber-300 bg-amber-50 text-slateNavy"
                  : "border-slate-200 bg-white text-slateNavy"
              }`}
            >
              <span>
                {i + 1}. {label}
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-label="Move up"
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 disabled:opacity-35"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Move down"
                  disabled={i === items.length - 1}
                  onClick={() => move(i, 1)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 disabled:opacity-35"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {won ? (
        <div className="rounded-xl bg-emerald-50 p-3 text-center text-xs font-extrabold text-formPass">
          Perfect session flow! +35 XP earned.
        </div>
      ) : (
        <PrimaryGlowButton onClick={checkOrder} className="w-full min-h-[44px] py-2 text-xs">
          Check Sequence
        </PrimaryGlowButton>
      )}
    </div>
  );
}
