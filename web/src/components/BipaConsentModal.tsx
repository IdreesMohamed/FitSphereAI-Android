"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { ShieldCheck, Lock, Trash2, X } from "lucide-react";

interface BipaConsentModalProps {
  onAccept: (signatureName: string) => void;
  onDecline: () => void;
}

export function BipaConsentModal({ onAccept, onDecline }: BipaConsentModalProps) {
  const [checked, setChecked] = useState(false);
  const [signature, setSignature] = useState("");
  const canConfirm = checked && signature.trim().length >= 2;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bipa-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 320, damping: 28 }}
        className="glass-card-strong relative w-full max-w-lg rounded-3xl p-6 text-slateNavy sm:p-7"
      >
        <button
          type="button"
          onClick={onDecline}
          aria-label="Close biometric consent dialog"
          className="glass-subtle absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full text-slateGray transition hover:text-slateNavy"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-vitalityTeal">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h2 id="bipa-title" className="text-lg font-bold tracking-tight">
              Biometric Privacy Notice (Illinois BIPA)
            </h2>
            <p className="text-xs font-semibold text-azureSky">
              740 ILCS 14/ Written Disclosure &amp; Ephemeral Consent
            </p>
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/90 p-4 text-xs leading-relaxed text-slateGray">
          <div className="flex gap-2.5">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-vitalityTeal" />
            <p className="m-0">
              <strong className="text-slateNavy">Collection Scope:</strong> Live camera frames are processed strictly inside volatile browser RAM to extract 33 anonymized 3D pose landmarks. Every frame is purged in under 33 ms with <strong>0% cloud video upload</strong>.
            </p>
          </div>
          <div className="flex gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-azureSky" />
            <p className="m-0">
              <strong className="text-slateNavy">Purpose:</strong> Real-time exercise form coaching, repetition counting, joint angle gauges, and mobility scorecard generation.
            </p>
          </div>
          <div className="flex gap-2.5">
            <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-formWarn" />
            <p className="m-0">
              <strong className="text-slateNavy">Retention &amp; Revocation:</strong> Derived numeric telemetry is purged immediately upon revocation in Profile or within 3 years of last interaction.
            </p>
          </div>
        </div>

        <label className="mt-4 flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl px-1 text-xs text-slateNavy">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            className="h-5 w-5 accent-vitalityTeal"
          />
          <span>I explicitly consent to ephemeral on-device pose processing under these BIPA terms.</span>
        </label>

        <div className="mt-2">
          <label htmlFor="bipa-sig" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slateGray">
            Electronic Signature (Full Name)
          </label>
          <input
            id="bipa-sig"
            type="text"
            value={signature}
            onChange={(e) => setSignature(e.target.value)}
            placeholder="e.g., Maya Patel"
            className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white px-4 text-sm text-slateNavy placeholder:text-slate-400 focus:border-vitalityTeal focus:outline-none"
          />
        </div>

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onDecline}
            className="glass-subtle min-h-[48px] flex-1 rounded-full px-5 text-sm font-semibold text-slateGray transition hover:text-slateNavy"
          >
            Continue Demo
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => onAccept(signature.trim())}
            className="min-h-[48px] flex-1 rounded-full bg-brand-gradient px-5 text-sm font-bold text-white shadow-teal-glow transition hover:shadow-teal-glow-lg disabled:cursor-not-allowed disabled:bg-slate-200 disabled:bg-none disabled:text-slate-400 disabled:shadow-none"
          >
            Consent &amp; Continue
          </button>
        </div>
      </motion.div>
    </div>
  );
}
