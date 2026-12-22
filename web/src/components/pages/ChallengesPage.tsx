"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Award,
  CheckCircle2,
  Flame,
  Loader2,
  Plus,
  Trophy,
  X,
} from "lucide-react";
import { useAppState, type ExerciseId } from "@/lib/appState";
import { platformApi, type ApiChallenge } from "@/lib/api";
import { EXERCISE_LIST } from "@/lib/exercises";
import {
  GlassCard,
  OutlinedGlassButton,
  PrimaryGlowButton,
  StaggerGroup,
  StaggerItem,
} from "../shared/MotionPrimitives";

export function ChallengesPage() {
  const { user, launchStudioWith } = useAppState();
  const [challenges, setChallenges] = useState<ApiChallenge[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  // Create Challenge form fields
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [exerciseId, setExerciseId] = useState<ExerciseId>("squats");
  const [cadence, setCadence] = useState<"Daily" | "Weekly" | "Monthly">("Weekly");
  const [durationDays, setDurationDays] = useState(7);
  const [targetValue, setTargetValue] = useState(50);
  const [targetUnit, setTargetUnit] = useState("reps");
  const [rules, setRules] = useState("Min 90% Form Score · Full range of motion");
  const [badgeName, setBadgeName] = useState("Form Champion");
  const [creating, setCreating] = useState(false);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const loadChallenges = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await platformApi.listChallenges(user.userId);
      setChallenges(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load challenges.");
    } finally {
      setLoading(false);
    }
  }, [user.userId]);

  useEffect(() => {
    void loadChallenges();
  }, [loadChallenges]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setErrorMsg(null);
    try {
      const created = await platformApi.createChallenge({
        creator_id: user.userId,
        name: name.trim(),
        description: description.trim(),
        exercise_id: exerciseId,
        cadence,
        duration_days: Number(durationDays),
        target_value: Number(targetValue),
        target_unit: targetUnit.trim() || "reps",
        rules: rules.trim(),
        badge_name: badgeName.trim() || "Form Finisher",
      });
      setChallenges((prev) => [created, ...prev]);
      setModalOpen(false);
      setName("");
      setDescription("");
      flash(`Challenge "${created.name}" created and live!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not create challenge.");
    } finally {
      setCreating(false);
    }
  };

  const handleToggleJoin = async (ch: ApiChallenge) => {
    try {
      const updated = await platformApi.toggleJoinChallenge(ch.challenge_id, user.userId);
      setChallenges((prev) =>
        prev.map((item) => (item.challenge_id === ch.challenge_id ? updated : item))
      );
      flash(updated.joined ? `Joined ${ch.name}!` : `Left ${ch.name}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Action failed.");
    }
  };

  const handleLogProgress = async (ch: ApiChallenge, delta: number) => {
    try {
      const updated = await platformApi.logChallengeProgress(ch.challenge_id, user.userId, delta);
      setChallenges((prev) =>
        prev.map((item) => (item.challenge_id === ch.challenge_id ? updated : item))
      );
      flash(
        updated.completed
          ? `Challenge complete! Unlocked "${ch.badge_name}" badge!`
          : `Logged +${delta} ${ch.target_unit}!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not log progress.");
    }
  };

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
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3.5 py-1.5 text-xs font-bold text-formWarn">
            <Trophy className="h-4 w-4" />
            Form-Gated Progress
          </span>
          <PrimaryGlowButton onClick={() => setModalOpen(true)} className="min-h-[44px] px-5 py-2 text-xs">
            <Plus className="h-4 w-4" />
            Create Challenge
          </PrimaryGlowButton>
        </div>
      </div>

      {toast && (
        <div role="status" className="rounded-2xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-bold text-vitalityTeal">
          {toast}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-formError">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12 text-sm text-slateGray">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-vitalityTeal" />
          Loading challenges...
        </div>
      ) : (
        <StaggerGroup className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {challenges.map((ch) => {
            const pct = Math.min(100, Math.round((ch.progress / Math.max(1, ch.target_value)) * 100));
            return (
              <StaggerItem key={ch.challenge_id}>
                <GlassCard strong className="flex h-full flex-col justify-between p-6">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                          ch.completed
                            ? "bg-emerald-50 text-formPass"
                            : ch.cadence === "Weekly"
                            ? "bg-azureWash text-azureDeep"
                            : "bg-teal-50 text-vitalityTeal"
                        }`}
                      >
                        {ch.completed ? "Completed ✓" : `${ch.cadence} · ${ch.duration_days}d`}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slateGray">
                        <Flame className="h-3.5 w-3.5 text-formWarn" />
                        {ch.participants} joined
                      </span>
                    </div>

                    <h2 className="mt-3 text-lg font-extrabold text-slateNavy">{ch.name}</h2>
                    <p className="mt-1 text-xs leading-relaxed text-slateGray">{ch.description}</p>
                    <p className="mt-2 text-[11px] font-medium text-slateNavy">
                      <strong>Rules:</strong> {ch.rules} · <span className="text-slateGray">by {ch.creator_name}</span>
                    </p>

                    <div className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slateNavy">
                      <Award className="h-4 w-4 text-vitalityTeal" />
                      Badge: {ch.badge_name}
                    </div>

                    {/* Progress Bar */}
                    <div className="mt-5 space-y-1.5">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="tabular-nums text-slateGray">
                          {ch.progress} / {ch.target_value} {ch.target_unit}
                        </span>
                        <span className="tabular-nums text-vitalityTeal">{pct}%</span>
                      </div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.55 }}
                          className="h-full rounded-full bg-brand-gradient"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap gap-2">
                    {ch.joined ? (
                      <>
                        <PrimaryGlowButton
                          className="flex-1 min-h-[44px] px-4 py-2 text-xs"
                          onClick={() => launchStudioWith(ch.exercise_id as ExerciseId, "challenge")}
                        >
                          Open Studio
                        </PrimaryGlowButton>
                        {!ch.completed && (
                          <OutlinedGlassButton
                            className="min-h-[44px] px-3.5 py-2 text-xs"
                            onClick={() => void handleLogProgress(ch, ch.target_unit === "sec" ? 15 : 10)}
                          >
                            +{ch.target_unit === "sec" ? 15 : 10} {ch.target_unit}
                          </OutlinedGlassButton>
                        )}
                        <OutlinedGlassButton
                          className="min-h-[44px] px-3 py-2 text-xs"
                          onClick={() => void handleToggleJoin(ch)}
                        >
                          <CheckCircle2 className="h-4 w-4 text-vitalityTeal" />
                          Joined
                        </OutlinedGlassButton>
                      </>
                    ) : (
                      <PrimaryGlowButton
                        className="w-full min-h-[44px] py-2 text-xs"
                        onClick={() => void handleToggleJoin(ch)}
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
      )}

      {/* CREATE CHALLENGE MODAL */}
      <AnimatePresence>
        {modalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-challenge-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm"
            onClick={() => setModalOpen(false)}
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
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="glass-subtle absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full text-slateGray"
              >
                <X className="h-4 w-4" />
              </button>

              <h2 id="create-challenge-title" className="text-lg font-extrabold text-slateNavy">
                Create Fitness Challenge
              </h2>
              <p className="mt-0.5 text-xs text-slateGray">
                Publish a challenge for other FitSphere athletes to discover and join.
              </p>

              <form onSubmit={handleCreate} className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slateNavy">Challenge Name</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., 7-Day Deep Squat Flow"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slateNavy"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slateNavy">Description</label>
                  <textarea
                    required
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="What will participants accomplish?"
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slateNavy"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slateNavy">Exercise / Activity</label>
                    <select
                      value={exerciseId}
                      onChange={(e) => setExerciseId(e.target.value as ExerciseId)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slateNavy"
                    >
                      {EXERCISE_LIST.map((ex) => (
                        <option key={ex.id} value={ex.id}>{ex.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slateNavy">Cadence</label>
                    <select
                      value={cadence}
                      onChange={(e) => setCadence(e.target.value as "Daily" | "Weekly" | "Monthly")}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slateNavy"
                    >
                      <option value="Daily">Daily</option>
                      <option value="Weekly">Weekly</option>
                      <option value="Monthly">Monthly</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slateNavy">Duration (days)</label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={durationDays}
                      onChange={(e) => setDurationDays(Number(e.target.value))}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slateNavy"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slateNavy">Target</label>
                    <input
                      type="number"
                      min={1}
                      value={targetValue}
                      onChange={(e) => setTargetValue(Number(e.target.value))}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slateNavy"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slateNavy">Unit</label>
                    <input
                      value={targetUnit}
                      onChange={(e) => setTargetUnit(e.target.value)}
                      placeholder="reps / sec"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slateNavy"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slateNavy">Challenge Rules</label>
                  <input
                    required
                    value={rules}
                    onChange={(e) => setRules(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slateNavy"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slateNavy">Reward Badge Name</label>
                  <input
                    value={badgeName}
                    onChange={(e) => setBadgeName(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slateNavy"
                  />
                </div>

                <div className="flex gap-2.5 pt-2">
                  <OutlinedGlassButton className="flex-1" onClick={() => setModalOpen(false)}>
                    Cancel
                  </OutlinedGlassButton>
                  <PrimaryGlowButton type="submit" disabled={creating} className="flex-1">
                    {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : "Publish Challenge"}
                  </PrimaryGlowButton>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
