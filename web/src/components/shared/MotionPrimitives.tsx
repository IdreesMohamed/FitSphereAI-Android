"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ShieldCheck } from "lucide-react";
import type { JointStatus } from "@/lib/biomechanics";

export const STATUS_HEX: Record<JointStatus, string> = {
  OPTIMAL: "#16A34A", // Vibrant Emerald
  MINOR_DEVIATION: "#D97706", // Warm Honey Gold
  MAJOR_ERROR: "#DC2626", // Soft Coral Red
};

/** Porcelain & Wellness Glass surface card. */
export function GlassCard({
  children,
  className = "",
  strong = false,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { strong?: boolean }) {
  return (
    <div
      className={`${strong ? "glass-card-strong" : "glass-card"} rounded-2xl ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

/** Staggered entrance wrapper (y: 15 -> 0, opacity: 0 -> 1, 50ms stagger). */
export function StaggerGroup({
  children,
  className = "",
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.05,
            delayChildren: delay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 14 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { type: "spring", stiffness: 320, damping: 28 },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** Primary Vitality Teal -> Fresh Sage Emerald pill button (>= 48px touch target). */
export function PrimaryGlowButton({
  children,
  className = "",
  onClick,
  type = "button",
  disabled = false,
  ariaLabel,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  ariaLabel?: string;
}) {
  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      whileHover={disabled ? undefined : { scale: 1.015 }}
      whileTap={disabled ? undefined : { scale: 0.985 }}
      className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-brand-gradient px-6 py-3 text-sm font-semibold text-white shadow-teal-glow transition-shadow hover:shadow-teal-glow-lg disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none ${className}`}
    >
      {children}
    </motion.button>
  );
}

/** Soft Azure secondary pill button (#E0F2FE with #0369A1 text). */
export function SoftAzureButton({
  children,
  className = "",
  onClick,
  type = "button",
  disabled = false,
  ariaLabel,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  ariaLabel?: string;
}) {
  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      whileHover={disabled ? undefined : { scale: 1.015 }}
      whileTap={disabled ? undefined : { scale: 0.985 }}
      className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-azureWash px-6 py-3 text-sm font-semibold text-azureDeep transition hover:bg-sky-200/80 disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
    >
      {children}
    </motion.button>
  );
}

/** Outlined glass secondary button (>= 48px touch target). */
export function OutlinedGlassButton({
  children,
  className = "",
  onClick,
  type = "button",
  disabled = false,
  ariaLabel,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  ariaLabel?: string;
}) {
  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      whileHover={disabled ? undefined : { scale: 1.01 }}
      whileTap={disabled ? undefined : { scale: 0.985 }}
      className={`glass-card-strong inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-slateNavy transition hover:border-vitalityTeal/45 disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
    >
      {children}
    </motion.button>
  );
}

/** Subtle 1.15x Rep Counter badge with soft teal ripple wave (#E0F2FE). */
export function RepCounterBadge({
  reps,
  label = "REPS",
  size = "md",
  suffix = "",
}: {
  reps: number;
  label?: string;
  size?: "sm" | "md" | "lg";
  suffix?: string;
}) {
  const [pulseKey, setPulseKey] = useState(0);

  useEffect(() => {
    if (reps > 0) setPulseKey((k) => k + 1);
  }, [reps]);

  const sizeClasses =
    size === "lg"
      ? "h-24 w-24 text-3xl"
      : size === "sm"
      ? "h-14 w-14 text-lg"
      : "h-20 w-20 text-2xl";

  return (
    <div className="relative inline-flex flex-col items-center gap-1.5">
      <div className="relative flex items-center justify-center">
        <AnimatePresence>
          {pulseKey > 0 && (
            <motion.span
              key={pulseKey}
              initial={{ scale: 1, opacity: 0.9 }}
              animate={{ scale: 1.4, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full border-2 border-vitalityTeal/50 bg-azureWash/70"
            />
          )}
        </AnimatePresence>
        <motion.div
          key={`badge-${pulseKey}`}
          initial={pulseKey > 0 ? { scale: 1.15 } : false}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 360, damping: 20 }}
          className={`${sizeClasses} tabular-nums relative flex items-center justify-center rounded-full border-2 border-vitalityTeal/40 bg-white font-extrabold text-slateNavy shadow-glass-soft`}
        >
          {reps}
          {suffix && <span className="text-xs font-bold text-slateGray">{suffix}</span>}
        </motion.div>
      </div>
      <span className="text-[11px] font-semibold uppercase tracking-widest text-slateGray">
        {label}
      </span>
    </div>
  );
}

/** 200ms smooth color-morphing Joint Angle Pill (Emerald -> Gold -> Coral). */
export function AnglePill({
  joint,
  angleDeg,
  status,
  className = "",
}: {
  joint: string;
  angleDeg: number;
  status: JointStatus;
  className?: string;
}) {
  return (
    <div
      className={`angle-pill-transition inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums backdrop-blur-md ${className}`}
      style={{
        backgroundColor: "rgba(255, 255, 255, 0.92)",
        borderColor: `${STATUS_HEX[status]}55`,
        color: "#0F172A",
        boxShadow: "0 4px 12px -2px rgba(15, 23, 42, 0.06)",
      }}
    >
      <span
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: STATUS_HEX[status] }}
        aria-hidden="true"
      />
      <span className="text-slateGray">{joint}:</span>
      <span>{Math.round(angleDeg)}°</span>
    </div>
  );
}

/** Circular radial score gauge (0-100) in soothing Teal/Azure. */
export function FormScoreRing({
  score,
  size = 116,
  strokeWidth = 9,
  label = "Form Score",
  sublabel,
  palette = "tealAzure",
}: {
  score: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
  palette?: "tealAzure" | "status";
}) {
  const clamped = Math.max(0, Math.min(100, score));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const status: JointStatus = clamped >= 80 ? "OPTIMAL" : clamped >= 60 ? "MINOR_DEVIATION" : "MAJOR_ERROR";
  const c1 = palette === "tealAzure" ? "#0D9488" : STATUS_HEX[status];
  const c2 = palette === "tealAzure" ? "#0284C7" : status === "OPTIMAL" ? "#10B981" : STATUS_HEX[status];
  const gradId = `score-ring-${size}-${label.replace(/\s+/g, "-")}-${palette}`;

  return (
    <div className="relative inline-flex flex-col items-center justify-center">
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={`${label}: ${Math.round(clamped)} out of 100`}>
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={c1} />
            <stop offset="100%" stopColor={c2} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(226, 232, 240, 0.9)"
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="tabular-nums text-2xl font-extrabold leading-none text-slateNavy">
          {Math.round(clamped)}
        </span>
        <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slateGray">
          {sublabel || label}
        </span>
      </div>
    </div>
  );
}

/** Calm BIPA Privacy pill badge. */
export function BipaBadge({
  label = "0% Cloud Video Processing",
  compact = false,
}: {
  label?: string;
  compact?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 font-semibold text-vitalityTeal ${
        compact ? "px-2.5 py-1 text-[11px]" : "px-3.5 py-1.5 text-xs"
      }`}
    >
      <ShieldCheck className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

/** Accessible ARIA live announcer. */
export function AriaLiveAnnouncer({ message }: { message: string }) {
  return (
    <div className="sr-only" aria-live="polite" aria-atomic="true">
      {message}
    </div>
  );
}

/** Animated Circular Equalizer Orb with expanding teal wave rings during voice output. */
export function VoiceCoachOrb({
  active,
  muted = false,
  onClick,
}: {
  active: boolean;
  muted?: boolean;
  onClick?: () => void;
}) {
  const speaking = active && !muted;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={muted ? "Unmute Voice Coach Orb" : speaking ? "Voice Coach speaking" : "Trigger Voice Coach cue"}
      className="relative flex h-12 w-12 items-center justify-center rounded-full focus-visible:outline-vitalityTeal"
    >
      {speaking && (
        <>
          <motion.span
            initial={{ scale: 1, opacity: 0.65 }}
            animate={{ scale: 1.75, opacity: 0 }}
            transition={{ duration: 1.1, repeat: Infinity, ease: "easeOut" }}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full border-2 border-vitalityTeal/60 bg-azureWash/50"
          />
          <motion.span
            initial={{ scale: 1, opacity: 0.5 }}
            animate={{ scale: 1.45, opacity: 0 }}
            transition={{ duration: 1.1, repeat: Infinity, ease: "easeOut", delay: 0.35 }}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full border border-sageEmerald/60"
          />
        </>
      )}
      <span
        className={`relative flex h-10 w-10 items-center justify-center rounded-full shadow-teal-glow transition ${
          muted ? "bg-slate-200 text-slateGray shadow-none" : "bg-brand-gradient text-white"
        }`}
      >
        <span className="inline-flex h-4 items-center gap-[2.5px]">
          {[1, 2, 3, 4].map((idx) => (
            <span
              key={idx}
              className={`w-[2.5px] rounded-full ${
                muted
                  ? "h-1 bg-slate-400"
                  : speaking
                  ? `h-3.5 bg-white animate-voice-bar voice-bar-${idx}`
                  : "h-1.5 bg-white/85"
              }`}
            />
          ))}
        </span>
      </span>
    </button>
  );
}
