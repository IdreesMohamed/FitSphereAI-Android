"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { platformApi, type ApiProfile } from "./api";

export type AppPage =
  | "home"
  | "auth"
  | "profile"
  | "studio"
  | "messages"
  | "posts"
  | "challenges"
  | "leaderboard"
  | "community";

export type ExerciseId =
  | "squats"
  | "pushups"
  | "pullups"
  | "planks"
  | "crunches"
  | "jumpingJacks";

export type StudioMode = "practice" | "challenge";

export interface BipaConsentRecord {
  granted: boolean;
  signatureName: string | null;
  grantedAt: string | null;
  revokedAt: string | null;
  version: string;
}

export interface UserProfile {
  userId: string;
  name: string;
  handle: string;
  email: string;
  avatarUrl: string | null;
  bio: string;
  fitnessInterests: string[];
  fitnessGoals: string;
  tier: "Pro" | "Trial" | "Starter";
  guild: string;
  globalRank: number;
  lifetimeReps: number;
  lifetimeTonnageKg: number;
  streakDays: number;
  avgFormScore: number;
  readinessScore: number;
  dailyPoints: number;
}

export interface AppStateContextValue {
  page: AppPage;
  setPage: (p: AppPage) => void;
  isAuthenticated: boolean;
  user: UserProfile;
  applyProfileUpdate: (p: ApiProfile) => void;
  refreshUser: () => Promise<void>;
  viewingProfileId: string;
  openUserProfile: (userId: string) => void;
  pendingMessageRecipientId: string | null;
  openMessageRequestTo: (userId: string) => void;
  clearPendingMessageRecipient: () => void;
  signIn: (name?: string, email?: string) => void;
  signOut: () => void;
  selectedExercise: ExerciseId;
  setSelectedExercise: (ex: ExerciseId) => void;
  studioMode: StudioMode;
  setStudioMode: (m: StudioMode) => void;
  launchStudioWith: (ex: ExerciseId, mode?: StudioMode) => void;
  highContrastSkeleton: boolean;
  setHighContrastSkeleton: (v: boolean) => void;
  voiceMuted: boolean;
  setVoiceMuted: (v: boolean) => void;
  bipa: BipaConsentRecord;
  grantBipaConsent: (signatureName: string) => void;
  revokeBipaAndPurge: () => void;
  purgeLog: string[];
  joinedChallengeIds: string[];
  toggleJoinChallenge: (id: string) => void;
}

const DEFAULT_USER: UserProfile = {
  userId: "u-maya",
  name: "Maya Patel",
  handle: "@mayamoves",
  email: "maya@fitsphere.ai",
  avatarUrl: null,
  bio: "Building pain-free squat depth, clean pull-ups, and calm daily consistency.",
  fitnessInterests: ["Squats & Mobility", "Core Stability", "Calisthenics"],
  fitnessGoals: "Hit 96% average squat form score and unlock 3-minute plank hold.",
  tier: "Pro",
  guild: "Chicago Loop Guild",
  globalRank: 4,
  lifetimeReps: 18420,
  lifetimeTonnageKg: 64280,
  streakDays: 19,
  avgFormScore: 93.6,
  readinessScore: 88,
  dailyPoints: 140,
};

const DEFAULT_BIPA: BipaConsentRecord = {
  granted: true,
  signatureName: "Maya Patel",
  grantedAt: "2026-12-10T14:22:00.000Z",
  revokedAt: null,
  version: "BIPA-2026.1",
};

function apiToUser(p: ApiProfile): UserProfile {
  return {
    userId: p.user_id,
    name: p.name,
    handle: p.handle,
    email: p.email,
    avatarUrl: p.avatar_url,
    bio: p.bio,
    fitnessInterests: p.fitness_interests,
    fitnessGoals: p.fitness_goals,
    tier: p.tier,
    guild: p.guild,
    globalRank: p.global_rank,
    lifetimeReps: p.lifetime_reps,
    lifetimeTonnageKg: p.lifetime_tonnage_kg,
    streakDays: p.streak_days,
    avgFormScore: p.avg_form_score,
    readinessScore: p.readiness_score,
    dailyPoints: p.daily_points,
  };
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [page, setPage] = useState<AppPage>("home");
  const [isAuthenticated, setIsAuthenticated] = useState(true);
  const [user, setUser] = useState<UserProfile>(DEFAULT_USER);
  const [viewingProfileId, setViewingProfileId] = useState<string>("u-maya");
  const [pendingMessageRecipientId, setPendingMessageRecipientId] = useState<string | null>(null);
  const [selectedExercise, setSelectedExercise] = useState<ExerciseId>("squats");
  const [studioMode, setStudioMode] = useState<StudioMode>("practice");
  const [highContrastSkeleton, setHighContrastSkeleton] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [bipa, setBipa] = useState<BipaConsentRecord>(DEFAULT_BIPA);
  const [joinedChallengeIds, setJoinedChallengeIds] = useState<string[]>(["squat-100", "plank-3m"]);
  const [purgeLog, setPurgeLog] = useState<string[]>([
    "[08:12:41] Ephemeral RAM cycle active — 0 raw frames retained (< 33 ms purge).",
    "[Yesterday] Biomechanical JSON report exported locally.",
  ]);

  const applyProfileUpdate = useCallback((p: ApiProfile) => {
    setUser(apiToUser(p));
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const profile = await platformApi.getProfile("u-maya");
      setUser(apiToUser(profile));
    } catch {
      // Keep local fallback when backend temporarily unavailable
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const openUserProfile = useCallback((userId: string) => {
    setViewingProfileId(userId);
    setPage("profile");
  }, []);

  const openMessageRequestTo = useCallback((userId: string) => {
    setPendingMessageRecipientId(userId);
    setPage("messages");
  }, []);

  const clearPendingMessageRecipient = useCallback(() => {
    setPendingMessageRecipientId(null);
  }, []);

  const signIn = useCallback((name?: string, email?: string) => {
    setIsAuthenticated(true);
    if (name || email) {
      setUser((prev) => ({
        ...prev,
        name: name?.trim() || prev.name,
        email: email?.trim() || prev.email,
      }));
    }
    setPage("home");
  }, []);

  const signOut = useCallback(() => {
    setIsAuthenticated(false);
    setPage("auth");
  }, []);

  const launchStudioWith = useCallback((ex: ExerciseId, mode: StudioMode = "practice") => {
    setSelectedExercise(ex);
    setStudioMode(mode);
    setPage("studio");
  }, []);

  const grantBipaConsent = useCallback((signatureName: string) => {
    const nowIso = new Date().toISOString();
    setBipa({
      granted: true,
      signatureName: signatureName.trim(),
      grantedAt: nowIso,
      revokedAt: null,
      version: "BIPA-2026.1",
    });
    setPurgeLog((prev) => [
      `[${new Date().toLocaleTimeString()}] BIPA consent granted electronically by "${signatureName.trim()}".`,
      ...prev.slice(0, 7),
    ]);
  }, []);

  const revokeBipaAndPurge = useCallback(() => {
    const nowIso = new Date().toISOString();
    setBipa((prev) => ({
      ...prev,
      granted: false,
      revokedAt: nowIso,
    }));
    setPurgeLog((prev) => [
      `[${new Date().toLocaleTimeString()}] Consent revoked. Volatile RAM buffers & derived telemetry purged.`,
      ...prev.slice(0, 7),
    ]);
  }, []);

  const toggleJoinChallenge = useCallback((id: string) => {
    setJoinedChallengeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }, []);

  return (
    <AppStateContext.Provider
      value={{
        page,
        setPage,
        isAuthenticated,
        user,
        applyProfileUpdate,
        refreshUser,
        viewingProfileId,
        openUserProfile,
        pendingMessageRecipientId,
        openMessageRequestTo,
        clearPendingMessageRecipient,
        signIn,
        signOut,
        selectedExercise,
        setSelectedExercise,
        studioMode,
        setStudioMode,
        launchStudioWith,
        highContrastSkeleton,
        setHighContrastSkeleton,
        voiceMuted,
        setVoiceMuted,
        bipa,
        grantBipaConsent,
        revokeBipaAndPurge,
        purgeLog,
        joinedChallengeIds,
        toggleJoinChallenge,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error("useAppState must be used inside AppStateProvider");
  return ctx;
}
