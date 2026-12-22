"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  Award,
  Camera,
  Download,
  Edit3,
  FileJson,
  Loader2,
  LogOut,
  MessageSquarePlus,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { useAppState } from "@/lib/appState";
import { platformApi, resolveMediaUrl, type ApiProfile } from "@/lib/api";
import {
  BipaBadge,
  GlassCard,
  OutlinedGlassButton,
  PrimaryGlowButton,
} from "../shared/MotionPrimitives";

const DEFAULT_RADAR = [
  { label: "Mobility", value: 86 },
  { label: "Stability", value: 82 },
  { label: "Endurance", value: 90 },
  { label: "Strength", value: 84 },
  { label: "Form Score", value: 94 },
];

interface HistoryRow {
  id: string;
  date: string;
  exercise: string;
  reps: string;
  accuracy: string;
  notes: string;
}

const INTEREST_OPTIONS = [
  "Squats & Mobility",
  "Core Stability",
  "Calisthenics",
  "Push-ups",
  "Pull-ups",
  "Cardio & HIIT",
  "Powerlifting",
  "Rehab",
  "Yoga & Recovery",
];

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function ProfilePage() {
  const {
    user,
    viewingProfileId,
    openUserProfile,
    setPage,
    applyProfileUpdate,
    openMessageRequestTo,
    bipa,
    grantBipaConsent,
    revokeBipaAndPurge,
    purgeLog,
    signOut,
  } = useAppState();

  const targetId = viewingProfileId || user.userId;
  const isOwnProfile = targetId === user.userId;

  const [profile, setProfile] = useState<ApiProfile | null>(null);
  const [radarMetrics, setRadarMetrics] = useState(DEFAULT_RADAR);
  const [workoutHistory, setWorkoutHistory] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmPurge, setConfirmPurge] = useState(false);

  // Edit Profile Modal state
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editHandle, setEditHandle] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editGoals, setEditGoals] = useState("");
  const [editGuild, setEditGuild] = useState("");
  const [editInterests, setEditInterests] = useState<string[]>([]);
  const [customInterest, setCustomInterest] = useState("");
  const [editAvatarUrl, setEditAvatarUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3200);
  };

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [data, analytics] = await Promise.all([
        platformApi.getProfile(targetId),
        platformApi.getProfileAnalytics(targetId),
      ]);
      setProfile(data);
      setRadarMetrics(analytics.radar);
      setWorkoutHistory(analytics.history);
      if (targetId === user.userId) applyProfileUpdate(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load profile.");
    } finally {
      setLoading(false);
    }
  }, [targetId, user.userId, applyProfileUpdate]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const openEditModal = () => {
    if (!profile) return;
    setEditName(profile.name);
    setEditHandle(profile.handle);
    setEditBio(profile.bio);
    setEditGoals(profile.fitness_goals);
    setEditGuild(profile.guild);
    setEditInterests(profile.fitness_interests || []);
    setEditAvatarUrl(profile.avatar_url);
    setEditOpen(true);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setErrorMsg(null);
    try {
      const up = await platformApi.uploadMedia(file);
      setEditAvatarUrl(up.url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Avatar upload failed.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const toggleInterest = (tag: string) => {
    setEditInterests((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const addCustomInterest = () => {
    const t = customInterest.trim();
    if (!t || editInterests.includes(t)) return;
    setEditInterests((prev) => [...prev, t]);
    setCustomInterest("");
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const updated = await platformApi.updateProfile(user.userId, {
        name: editName.trim(),
        handle: editHandle.trim(),
        bio: editBio.trim(),
        fitness_goals: editGoals.trim(),
        guild: editGuild.trim(),
        fitness_interests: editInterests,
        avatar_url: editAvatarUrl,
      });
      setProfile((prev) => ({
        ...updated,
        workout_videos: prev?.workout_videos ?? [],
        saved_posts_count: prev?.saved_posts_count ?? 0,
      }));
      applyProfileUpdate(updated);
      setEditOpen(false);
      flash("Profile updated and saved across FitSphere AI!");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteVideo = async (videoId: string) => {
    try {
      await platformApi.deleteWorkoutVideo(videoId, user.userId);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              workout_videos: (prev.workout_videos ?? []).filter((v) => v.video_id !== videoId),
            }
          : prev
      );
      flash("Workout video removed.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not delete video.");
    }
  };

  const handleDownloadJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      athlete: profile,
      biomechanicalRadar: radarMetrics,
      workouts: workoutHistory,
      bipaConsent: bipa,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "fitsphere-kinematic-passport.json";
    a.click();
    URL.revokeObjectURL(url);
    flash("JSON kinematic report downloaded locally.");
  };

  const handlePrintPdf = () => {
    if (typeof window !== "undefined") window.print();
    flash("Opened print dialog for PDF export.");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-slateGray">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-vitalityTeal" />
        Loading profile...
      </div>
    );
  }

  if (!profile) {
    return (
      <GlassCard className="mx-auto max-w-lg p-8 text-center">
        <p className="text-sm text-slateGray">{errorMsg || "Profile unavailable."}</p>
        <OutlinedGlassButton className="mt-4" onClick={() => setPage("leaderboard")}>
          Back to Leaderboard
        </OutlinedGlassButton>
      </GlassCard>
    );
  }

  const avatarSrc = resolveMediaUrl(profile.avatar_url);
  const videos = profile.workout_videos ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      {/* Navigation Helper Bar when inspecting another athlete */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setPage("leaderboard")}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white/80 px-4 text-xs font-bold text-slateGray shadow-sm hover:text-slateNavy"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Leaderboard
        </button>
        {!isOwnProfile && (
          <button
            type="button"
            onClick={() => openUserProfile(user.userId)}
            className="text-xs font-bold text-azureSky hover:underline"
          >
            View My Profile →
          </button>
        )}
      </div>

      {notice && (
        <div role="status" className="rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 text-xs font-bold text-vitalityTeal">
          {notice}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-formError">
          {errorMsg}
        </div>
      )}

      {/* Bio Header: Kinematic Passport */}
      <GlassCard strong className="space-y-4 p-6">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            {avatarSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarSrc}
                alt={profile.name}
                className="h-20 w-20 shrink-0 rounded-3xl object-cover shadow-teal-glow"
              />
            ) : (
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl bg-teal-azure text-2xl font-extrabold text-white shadow-teal-glow">
                {initialsOf(profile.name)}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-extrabold text-slateNavy sm:text-2xl">{profile.name}</h1>
                <span className="rounded-full bg-brand-gradient px-3 py-0.5 text-[11px] font-bold text-white">
                  {profile.tier}
                </span>
                {profile.global_rank > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-azureWash px-2.5 py-0.5 text-[11px] font-bold text-azureDeep">
                    <Award className="h-3 w-3" /> Global #{profile.global_rank}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slateGray">
                {profile.handle} • {profile.guild} • {profile.streak_days}-day streak
              </p>
              {profile.bio && <p className="mt-1.5 max-w-xl text-sm text-slateNavy">{profile.bio}</p>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isOwnProfile ? (
              <>
                <PrimaryGlowButton onClick={openEditModal} className="min-h-[44px] px-5 py-2 text-xs">
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit Profile
                </PrimaryGlowButton>
                <button
                  type="button"
                  onClick={signOut}
                  className="glass-subtle inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-slateGray hover:text-formError"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </>
            ) : (
              <PrimaryGlowButton
                onClick={() => openMessageRequestTo(profile.user_id)}
                className="min-h-[44px] px-5 py-2 text-xs"
              >
                <MessageSquarePlus className="h-4 w-4" />
                Send Message Request
              </PrimaryGlowButton>
            )}
          </div>
        </div>

        {/* Interests + Goals + KPIs */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200/80 pt-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap gap-1.5">
              {(profile.fitness_interests || []).map((tag) => (
                <span key={tag} className="rounded-full bg-teal-50 px-3 py-1 text-[11px] font-bold text-vitalityTeal">
                  {tag}
                </span>
              ))}
            </div>
            {profile.fitness_goals && (
              <p className="m-0 text-xs text-slateGray">
                <strong className="text-slateNavy">Goal:</strong> {profile.fitness_goals}
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="glass-subtle rounded-2xl px-4 py-2 text-center">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slateGray">Reps</div>
              <div className="tabular-nums text-base font-extrabold text-slateNavy">
                {profile.lifetime_reps.toLocaleString()}
              </div>
            </div>
            <div className="glass-subtle rounded-2xl px-4 py-2 text-center">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slateGray">Form</div>
              <div className="tabular-nums text-base font-extrabold text-formPass">
                {profile.avg_form_score.toFixed(1)}%
              </div>
            </div>
            <div className="glass-subtle rounded-2xl px-4 py-2 text-center">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slateGray">Tonnage</div>
              <div className="tabular-nums text-base font-extrabold text-vitalityTeal">
                {(profile.lifetime_tonnage_kg / 1000).toFixed(1)}t
              </div>
            </div>
          </div>
        </div>
      </GlassCard>

      {/* WORKOUT VIDEO HISTORY */}
      <GlassCard strong className="p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slateNavy">
              <Video className="h-5 w-5 text-vitalityTeal" />
              Workout Video History
            </h2>
            <p className="text-xs text-slateGray">
              Recorded &amp; saved workout clips from AI Studio ({videos.length} saved)
            </p>
          </div>
          {isOwnProfile && (
            <button
              type="button"
              onClick={() => setPage("studio")}
              className="rounded-full bg-azureWash px-4 py-2 text-xs font-bold text-azureDeep hover:bg-sky-200/70"
            >
              Record New in Studio →
            </button>
          )}
        </div>

        {videos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-xs text-slateGray">
            {isOwnProfile
              ? "No recorded workout videos yet. Open AI Studio and tap Record to save a session here!"
              : "This athlete has not shared any recorded workout videos yet."}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {videos.map((v) => {
              const src = resolveMediaUrl(v.video_url) ?? v.video_url;
              return (
                <div key={v.video_id} className="glass-subtle overflow-hidden rounded-2xl">
                  <video src={src} controls className="aspect-video w-full bg-slate-100 object-contain" />
                  <div className="space-y-1.5 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-slateNavy">{v.title}</div>
                        <div className="text-[11px] text-slateGray">
                          {new Date(v.created_at).toLocaleDateString()} · {v.duration_sec}s · {v.reps} reps
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-formPass tabular-nums">
                        {Math.round(v.form_score)}%
                      </span>
                    </div>
                    {v.notes && <p className="m-0 text-[11px] text-slateGray">{v.notes}</p>}
                    {isOwnProfile && (
                      <div className="flex items-center justify-between pt-1">
                        <a
                          href={src}
                          download
                          className="text-[11px] font-bold text-azureSky hover:underline"
                        >
                          Download
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleDeleteVideo(v.video_id)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-formError hover:underline"
                        >
                          <Trash2 className="h-3 w-3" /> Delete
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>

      {/* Radar Chart + BIPA Panel */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <GlassCard className="p-6 lg:col-span-6">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slateNavy">Biomechanical Radar Profile</h2>
              <p className="text-xs text-slateGray">5-axis composite rating normalized from last 30 days</p>
            </div>
            <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-vitalityTeal tabular-nums">
              {profile.avg_form_score.toFixed(1)} Form
            </span>
          </div>
          <div className="flex justify-center py-2">
            <RadarChartSvg metrics={radarMetrics} />
          </div>
          <div className="mt-2 grid grid-cols-5 gap-2 text-center">
            {radarMetrics.map((m) => (
              <div key={m.label} className="glass-subtle rounded-xl py-2">
                <div className="tabular-nums text-sm font-extrabold text-slateNavy">{m.value}</div>
                <div className="text-[10px] font-medium text-slateGray">{m.label}</div>
              </div>
            ))}
          </div>
        </GlassCard>

        {isOwnProfile ? (
          <GlassCard className="flex flex-col justify-between space-y-5 p-6 lg:col-span-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${bipa.granted ? "bg-teal-50 text-vitalityTeal" : "bg-amber-50 text-formWarn"}`}>
                    {bipa.granted ? <ShieldCheck className="h-5 w-5" /> : <ShieldAlert className="h-5 w-5" />}
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slateNavy">BIPA Privacy Governance</h2>
                    <p className="text-xs text-slateGray">740 ILCS 14/ • Policy {bipa.version}</p>
                  </div>
                </div>
                <BipaBadge label={bipa.granted ? "Consent Active" : "Paused"} compact />
              </div>

              <div className="glass-subtle space-y-2 rounded-2xl p-4 text-xs text-slateGray">
                <div className="flex justify-between">
                  <span>Electronic Signer</span>
                  <strong className="text-slateNavy">{bipa.signatureName || "—"}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Saved Posts</span>
                  <strong className="text-slateNavy">{profile.saved_posts_count ?? 0}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Raw Stream Storage</span>
                  <strong className="text-formPass">Opt-in Recordings Only</strong>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {bipa.granted ? (
                  !confirmPurge ? (
                    <button
                      type="button"
                      onClick={() => setConfirmPurge(true)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full border border-red-200 bg-red-50 px-4 text-xs font-bold text-formError transition hover:bg-red-100"
                    >
                      <Trash2 className="h-4 w-4" />
                      Revoke Consent &amp; Purge
                    </button>
                  ) : (
                    <div className="flex w-full gap-2">
                      <OutlinedGlassButton className="flex-1 text-xs" onClick={() => setConfirmPurge(false)}>
                        Cancel
                      </OutlinedGlassButton>
                      <button
                        type="button"
                        onClick={() => {
                          revokeBipaAndPurge();
                          setConfirmPurge(false);
                        }}
                        className="min-h-[48px] flex-1 rounded-full bg-formError px-4 text-xs font-bold text-white"
                      >
                        Confirm Purge
                      </button>
                    </div>
                  )
                ) : (
                  <PrimaryGlowButton className="w-full text-xs" onClick={() => grantBipaConsent(profile.name)}>
                    <ShieldCheck className="h-4 w-4" />
                    Re-Enable BIPA Consent
                  </PrimaryGlowButton>
                )}
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-200/80 pt-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slateGray">
                Data Export &amp; Audit Log
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <OutlinedGlassButton className="rounded-xl px-3 text-xs" onClick={handleDownloadJson}>
                  <FileJson className="h-4 w-4 text-vitalityTeal" />
                  Export JSON
                </OutlinedGlassButton>
                <OutlinedGlassButton className="rounded-xl px-3 text-xs" onClick={handlePrintPdf}>
                  <Printer className="h-4 w-4 text-azureSky" />
                  PDF Report
                </OutlinedGlassButton>
              </div>
              <div className="max-h-20 overflow-y-auto rounded-xl bg-slate-50 px-3 py-2 font-mono text-[10px] text-slateGray">
                {purgeLog[0]}
              </div>
            </div>
          </GlassCard>
        ) : (
          <GlassCard className="flex flex-col justify-center space-y-4 p-6 lg:col-span-6">
            <h2 className="text-base font-bold text-slateNavy">Connect with {profile.name.split(" ")[0]}</h2>
            <p className="text-sm text-slateGray">
              Send a message request to share mobility cues, compare form accuracy, or invite them into your weekly challenge.
            </p>
            <PrimaryGlowButton onClick={() => openMessageRequestTo(profile.user_id)}>
              <MessageSquarePlus className="h-4 w-4" />
              Send Message Request
            </PrimaryGlowButton>
          </GlassCard>
        )}
      </div>

      {/* Workout History Table */}
      <GlassCard className="p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slateNavy">Workout History Log</h2>
            <p className="text-xs text-slateGray">Derived kinematic summaries</p>
          </div>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-azureWash px-4 text-xs font-bold text-azureDeep hover:bg-sky-200/70"
          >
            <Download className="h-3.5 w-3.5" />
            Download All
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slateGray">
                <th className="pb-3">Date</th>
                <th className="pb-3">Exercise</th>
                <th className="pb-3">Volume</th>
                <th className="pb-3">Form Score</th>
                <th className="pb-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {workoutHistory.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-xs text-slateGray">
                    No workout entries logged yet — record a session in AI Studio or join a challenge!
                  </td>
                </tr>
              ) : (
                workoutHistory.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="py-3 tabular-nums text-xs text-slateGray">{row.date}</td>
                    <td className="py-3 font-bold text-slateNavy">{row.exercise}</td>
                    <td className="py-3 tabular-nums text-xs font-semibold text-slateNavy">{row.reps}</td>
                    <td className="py-3">
                      <span className="tabular-nums rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-formPass">
                        {row.accuracy}
                      </span>
                    </td>
                    <td className="py-3 text-xs text-slateGray">{row.notes}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </GlassCard>

      {/* EDIT PROFILE MODAL */}
      <AnimatePresence>
        {editOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-profile-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm"
            onClick={() => setEditOpen(false)}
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
                onClick={() => setEditOpen(false)}
                aria-label="Close edit profile"
                className="glass-subtle absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full text-slateGray"
              >
                <X className="h-4 w-4" />
              </button>

              <h2 id="edit-profile-title" className="text-lg font-extrabold text-slateNavy">
                Edit Profile
              </h2>

              <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
                {/* Avatar Upload */}
                <div className="flex items-center gap-4">
                  {resolveMediaUrl(editAvatarUrl) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={resolveMediaUrl(editAvatarUrl)!}
                      alt="Profile preview"
                      className="h-16 w-16 rounded-2xl object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-azure text-lg font-extrabold text-white">
                      {initialsOf(editName || profile.name)}
                    </div>
                  )}
                  <div>
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                    <OutlinedGlassButton
                      className="min-h-[40px] px-4 py-1.5 text-xs"
                      onClick={() => avatarInputRef.current?.click()}
                      disabled={uploadingAvatar}
                    >
                      <Camera className="h-4 w-4 text-vitalityTeal" />
                      {uploadingAvatar ? "Uploading..." : "Upload Picture"}
                    </OutlinedGlassButton>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slateNavy">Display Name</label>
                    <input
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slateNavy"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slateNavy">Username</label>
                    <input
                      required
                      value={editHandle}
                      onChange={(e) => setEditHandle(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slateNavy"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slateNavy">Bio</label>
                  <textarea
                    rows={2}
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slateNavy"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slateNavy">Fitness Goals</label>
                    <input
                      value={editGoals}
                      onChange={(e) => setEditGoals(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slateNavy"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slateNavy">Guild / Club</label>
                    <input
                      value={editGuild}
                      onChange={(e) => setEditGuild(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slateNavy"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slateNavy">Fitness Interests</label>
                  <div className="flex flex-wrap gap-1.5">
                    {INTEREST_OPTIONS.map((tag) => {
                      const active = editInterests.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleInterest(tag)}
                          className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                            active
                              ? "bg-brand-gradient text-white"
                              : "bg-slate-100 text-slateGray hover:bg-slate-200"
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2 flex gap-2">
                    <input
                      value={customInterest}
                      onChange={(e) => setCustomInterest(e.target.value)}
                      placeholder="Add custom interest..."
                      className="min-h-[38px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slateNavy"
                    />
                    <button
                      type="button"
                      onClick={addCustomInterest}
                      className="rounded-xl bg-azureWash px-3 text-xs font-bold text-azureDeep"
                    >
                      Add
                    </button>
                  </div>
                </div>

                <div className="flex gap-2.5 pt-2">
                  <OutlinedGlassButton className="flex-1" onClick={() => setEditOpen(false)}>
                    Cancel
                  </OutlinedGlassButton>
                  <PrimaryGlowButton type="submit" disabled={saving} className="flex-1">
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Changes"}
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

function RadarChartSvg({ metrics }: { metrics: Array<{ label: string; value: number }> }) {
  const size = 260;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 88;
  const count = metrics.length;
  const angleFor = (i: number) => (Math.PI * 2 * i) / count - Math.PI / 2;
  const ptFor = (i: number, pct: number) => {
    const a = angleFor(i);
    const r = (pct / 100) * maxR;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  };
  const dataPoly = metrics.map((m, i) => ptFor(i, m.value).join(",")).join(" ");

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="5-axis biomechanical radar chart">
      {[25, 50, 75, 100].map((lvl) => (
        <polygon
          key={lvl}
          points={metrics.map((_, i) => ptFor(i, lvl).join(",")).join(" ")}
          fill="none"
          stroke="rgba(148, 163, 184, 0.28)"
          strokeWidth="1"
        />
      ))}
      {metrics.map((m, i) => {
        const [x, y] = ptFor(i, 100);
        const [lx, ly] = ptFor(i, 122);
        return (
          <g key={m.label}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(148, 163, 184, 0.28)" strokeWidth="1" />
            <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fill="#475569" fontSize="11" fontWeight="700">
              {m.label}
            </text>
          </g>
        );
      })}
      <polygon points={dataPoly} fill="rgba(13, 148, 136, 0.18)" stroke="#0D9488" strokeWidth="2.5" strokeLinejoin="round" />
      {metrics.map((m, i) => {
        const [px, py] = ptFor(i, m.value);
        return <circle key={m.label} cx={px} cy={py} r="4.5" fill="#FFFFFF" stroke="#0D9488" strokeWidth="2.5" />;
      })}
    </svg>
  );
}
