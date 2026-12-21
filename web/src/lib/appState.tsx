"use client";

import React, { createContext, useCallback, useContext, useState } from "react";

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
  name: string;
  handle: string;
  email: string;
  tier: "Pro" | "Trial" | "Starter";
  globalRank: number;
  lifetimeReps: number;
  lifetimeTonnageKg: number;
  streakDays: number;
  avgFormScore: number;
  readinessScore: number;
}

export interface AppStateContextValue {
  page: AppPage;
  setPage: (p: AppPage) => void;
  isAuthenticated: boolean;
  user: UserProfile;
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
  name: "Maya Patel",
  handle: "@mayamoves",
  email: "maya@fitsphere.ai",
  tier: "Pro",
  globalRank: 142,
  lifetimeReps: 18420,
  lifetimeTonnageKg: 64280,
  streakDays: 19,
  avgFormScore: 93.6,
  readinessScore: 88,
};

const DEFAULT_BIPA: BipaConsentRecord = {
  granted: true,
  signatureName: "Maya Patel",
  grantedAt: "2026-12-10T14:22:00.000Z",
  revokedAt: null,
  version: "BIPA-2026.1",
};

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [page, setPage] = useState<AppPage>("home");
  const [isAuthenticated, setIsAuthenticated] = useState(true);
  const [user, setUser] = useState<UserProfile>(DEFAULT_USER);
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
