"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  Fingerprint,
  KeyRound,
  Mail,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { useAppState } from "@/lib/appState";
import { BipaConsentModal } from "../BipaConsentModal";
import {
  BipaBadge,
  GlassCard,
  OutlinedGlassButton,
  PrimaryGlowButton,
} from "../shared/MotionPrimitives";

export function AuthPage() {
  const { signIn, grantBipaConsent } = useAppState();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [magicSent, setMagicSent] = useState(false);
  const [showBipa, setShowBipa] = useState(false);
  const [passkeyStatus, setPasskeyStatus] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "register") {
      setShowBipa(true);
      return;
    }
    setMagicSent(true);
    setTimeout(() => {
      signIn(name || "Maya Patel", email || "maya@fitsphere.ai");
    }, 900);
  };

  const handlePasskey = () => {
    setPasskeyStatus("Verifying Passkey / Biometric credential...");
    setTimeout(() => {
      setPasskeyStatus("Verified — signing in.");
      signIn("Maya Patel", "maya@fitsphere.ai");
    }, 700);
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-140px)] max-w-5xl items-center justify-center py-6">
      {showBipa && (
        <BipaConsentModal
          onAccept={(sig) => {
            grantBipaConsent(sig);
            setShowBipa(false);
            signIn(sig, email || "athlete@fitsphere.ai");
          }}
          onDecline={() => setShowBipa(false)}
        />
      )}

      <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-12">
        {/* Left Calm Welcome Panel */}
        <div className="hidden space-y-5 lg:col-span-6 lg:block">
          <BipaBadge label="Privacy-First • 0% Cloud Video" />
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-slateNavy">
            Calm, clinical-grade{" "}
            <span className="brand-gradient-text">motion coaching</span> built around trust.
          </h1>
          <p className="max-w-md text-base leading-relaxed text-slateGray">
            Sign in with OAuth2, a passwordless email magic link, or instant biometric Passkeys. Every video frame stays strictly inside local volatile RAM.
          </p>
          <div className="space-y-2.5 pt-2 text-sm text-slateNavy">
            {[
              "6 biomechanical exercise modules with live 5-phase FSM gating",
              "Anonymized skeletal replays — share progress without raw video",
              "Explicit Illinois BIPA consent & one-click telemetry purge",
            ].map((item) => (
              <div key={item} className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-vitalityTeal" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Dual-Mode Glass Auth Card */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 280, damping: 26 }}
          className="lg:col-span-6"
        >
          <GlassCard strong className="mx-auto max-w-md rounded-3xl p-6 sm:p-8">
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-teal-glow">
                  <Sparkles className="h-5 w-5" />
                </span>
                <div>
                  <div className="text-base font-extrabold text-slateNavy">FitSphere AI</div>
                  <div className="text-[11px] font-medium text-slateGray">Auth Gateway</div>
                </div>
              </div>
              <span className="rounded-full bg-azureWash px-3 py-1 text-[11px] font-bold text-azureDeep">
                TLS + Passkeys
              </span>
            </div>

            {/* Dual-mode switcher */}
            <div className="glass-subtle mb-5 grid grid-cols-2 rounded-full p-1" role="tablist" aria-label="Authentication mode">
              {(["login", "register"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => {
                    setMode(m);
                    setMagicSent(false);
                  }}
                  className={`min-h-[40px] rounded-full text-xs font-bold transition ${
                    mode === m
                      ? "bg-white text-slateNavy shadow-sm"
                      : "text-slateGray hover:text-slateNavy"
                  }`}
                >
                  {m === "login" ? "Sign In" : "Create Account"}
                </button>
              ))}
            </div>

            {/* OAuth2 Buttons */}
            <div className="grid grid-cols-2 gap-2.5">
              <OutlinedGlassButton
                className="w-full rounded-xl px-3 text-xs"
                onClick={() => (mode === "register" ? setShowBipa(true) : signIn("Maya Patel", "maya@gmail.com"))}
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z" />
                  <path fill="#FBBC05" d="M5.84 14.09a6.97 6.97 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84Z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z" />
                </svg>
                Google
              </OutlinedGlassButton>
              <OutlinedGlassButton
                className="w-full rounded-xl px-3 text-xs"
                onClick={() => (mode === "register" ? setShowBipa(true) : signIn("Maya Patel", "maya@icloud.com"))}
              >
                <svg className="h-4 w-4 fill-slateNavy" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M16.36 1.43c0 1.14-.42 2.2-1.1 2.97-.74.83-1.95 1.47-3.03 1.38-.12-1.08.4-2.2 1.09-2.92.76-.81 2.05-1.42 3.04-1.43ZM20.73 17.16c-.53 1.22-.79 1.77-1.48 2.85-.96 1.49-2.32 3.35-4 3.36-1.5.02-1.88-.97-3.9-.96-2.02.01-2.44.98-3.94.96-1.68-.02-2.97-1.7-3.93-3.18-2.69-4.15-2.98-9.03-1.31-11.62 1.18-1.83 3.05-2.91 4.82-2.91 1.79 0 2.92.98 4.4.98 1.44 0 2.31-.98 4.38-.98 1.57 0 3.24.86 4.42 2.34-3.88 2.12-3.25 7.66.54 9.16Z" />
                </svg>
                Apple
              </OutlinedGlassButton>
            </div>

            <div className="my-5 flex items-center gap-3 text-[11px] font-medium text-slateGray">
              <span className="h-px flex-1 bg-slate-200" />
              <span>or email magic link</span>
              <span className="h-px flex-1 bg-slate-200" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === "register" && (
                <div>
                  <label htmlFor="auth-name" className="mb-1 block text-xs font-semibold text-slateNavy">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Maya Patel"
                    className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white px-4 text-sm text-slateNavy placeholder:text-slate-400 focus:border-vitalityTeal focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="mb-1 block text-xs font-semibold text-slateNavy">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slateNavy placeholder:text-slate-400 focus:border-vitalityTeal focus:outline-none"
                  />
                </div>
              </div>

              {mode === "register" && (
                <div className="flex items-start gap-2 rounded-xl border border-teal-100 bg-teal-50/70 p-3 text-[11px] text-slateGray">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-vitalityTeal" />
                  <span>
                    Illinois BIPA written privacy disclosure opens before activating camera coaching.
                  </span>
                </div>
              )}

              <PrimaryGlowButton type="submit" className="w-full rounded-xl">
                {magicSent
                  ? "Magic Link Sent! Opening Home..."
                  : mode === "register"
                  ? "Continue to BIPA Consent"
                  : "Send Magic Link"}
                <ArrowRight className="h-4 w-4" />
              </PrimaryGlowButton>
            </form>

            {/* Biometric Quick-Auth (Passkeys / Face ID / Fingerprint) */}
            <button
              type="button"
              onClick={handlePasskey}
              className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-sky-200 bg-azureWash/70 px-4 text-xs font-bold text-azureDeep transition hover:bg-azureWash"
            >
              <Fingerprint className="h-4 w-4" />
              <span>Quick-Auth with Passkey / Face ID</span>
              <KeyRound className="h-3.5 w-3.5 opacity-75" />
            </button>

            {passkeyStatus && (
              <p className="mt-2 text-center text-xs font-semibold text-vitalityTeal">{passkeyStatus}</p>
            )}
          </GlassCard>
        </motion.div>
      </div>
    </div>
  );
}
