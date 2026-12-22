"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Fingerprint,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useAppState } from "@/lib/appState";
import { platformApi } from "@/lib/api";
import { BipaConsentModal } from "../BipaConsentModal";
import {
  BipaBadge,
  GlassCard,
  OutlinedGlassButton,
  PrimaryGlowButton,
} from "../shared/MotionPrimitives";

export function AuthPage() {
  const { signIn, applyProfileUpdate, grantBipaConsent } = useAppState();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showBipa, setShowBipa] = useState(false);
  const [passkeyStatus, setPasskeyStatus] = useState<string | null>(null);

  const completeRegister = async (signatureName: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await platformApi.register({
        name: name.trim() || signatureName,
        email: email.trim(),
        password: password || "fitsphere-demo",
      });
      if (typeof window !== "undefined") {
        localStorage.setItem("fitsphere_jwt", res.access_token);
      }
      applyProfileUpdate(res.user);
      signIn(res.user.name, res.user.email);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (mode === "register") {
      setShowBipa(true);
      return;
    }
    setLoading(true);
    try {
      const res = await platformApi.login({ email: email.trim(), password });
      if (typeof window !== "undefined") {
        localStorage.setItem("fitsphere_jwt", res.access_token);
      }
      applyProfileUpdate(res.user);
      signIn(res.user.name, res.user.email);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Invalid email or password.");
    } finally {
      setLoading(false);
    }
  };

  const handleDemoContinue = () => {
    setPasskeyStatus("Continuing with demo athlete Maya Patel...");
    signIn("Maya Patel", "maya@fitsphere.ai");
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-140px)] max-w-5xl items-center justify-center py-6">
      {showBipa && (
        <BipaConsentModal
          onAccept={(sig) => {
            grantBipaConsent(sig);
            setShowBipa(false);
            void completeRegister(sig);
          }}
          onDecline={() => setShowBipa(false)}
        />
      )}

      <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-12">
        <div className="hidden space-y-5 lg:col-span-6 lg:block">
          <BipaBadge label="Privacy-First • JWT + BIPA Consent" />
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-slateNavy">
            Calm, clinical-grade{" "}
            <span className="brand-gradient-text">motion coaching</span> built around trust.
          </h1>
          <p className="max-w-md text-base leading-relaxed text-slateGray">
            Register or sign in with scrypt-hashed credentials and signed JWT sessions, or explore immediately with the seeded demo profile.
          </p>
          <div className="space-y-2.5 pt-2 text-sm text-slateNavy">
            {[
              "6 biomechanical exercise modules with live 5-phase FSM gating",
              "Real photo/video community feed & saved workout video history",
              "Explicit Illinois BIPA consent & one-click telemetry purge",
            ].map((item) => (
              <div key={item} className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-vitalityTeal" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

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
                JWT Auth
              </span>
            </div>

            <div className="glass-subtle mb-5 grid grid-cols-2 rounded-full p-1" role="tablist">
              {(["login", "register"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => {
                    setMode(m);
                    setErrorMsg(null);
                  }}
                  className={`min-h-[40px] rounded-full text-xs font-bold transition ${
                    mode === m ? "bg-white text-slateNavy shadow-sm" : "text-slateGray hover:text-slateNavy"
                  }`}
                >
                  {m === "login" ? "Sign In" : "Create Account"}
                </button>
              ))}
            </div>

            {errorMsg && (
              <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-formError">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === "register" && (
                <div>
                  <label htmlFor="auth-name" className="mb-1 block text-xs font-semibold text-slateNavy">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jordan Alvarez"
                    className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white px-4 text-sm text-slateNavy focus:border-vitalityTeal focus:outline-none"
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
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slateNavy focus:border-vitalityTeal focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-pw" className="mb-1 block text-xs font-semibold text-slateNavy">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="auth-pw"
                    required
                    minLength={mode === "register" ? 6 : 1}
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === "register" ? "At least 6 characters" : "Enter password"}
                    className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slateNavy focus:border-vitalityTeal focus:outline-none"
                  />
                </div>
              </div>

              {mode === "register" && (
                <div className="flex items-start gap-2 rounded-xl border border-teal-100 bg-teal-50/70 p-3 text-[11px] text-slateGray">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-vitalityTeal" />
                  <span>Illinois BIPA written disclosure opens before creating your account.</span>
                </div>
              )}

              <PrimaryGlowButton type="submit" disabled={loading} className="w-full rounded-xl">
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {mode === "register" ? "Continue to BIPA Consent" : "Sign In"}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </PrimaryGlowButton>
            </form>

            <div className="my-4 flex items-center gap-3 text-[11px] font-medium text-slateGray">
              <span className="h-px flex-1 bg-slate-200" />
              <span>or quick demo</span>
              <span className="h-px flex-1 bg-slate-200" />
            </div>

            <OutlinedGlassButton className="w-full rounded-xl text-xs" onClick={handleDemoContinue}>
              <Fingerprint className="h-4 w-4 text-vitalityTeal" />
              Continue as Demo Athlete (Maya Patel)
              <KeyRound className="h-3.5 w-3.5 opacity-60" />
            </OutlinedGlassButton>

            {passkeyStatus && (
              <p className="mt-2 text-center text-xs font-semibold text-vitalityTeal">{passkeyStatus}</p>
            )}
          </GlassCard>
        </motion.div>
      </div>
    </div>
  );
}
