"use client";

import React, { useState } from "react";
import {
  Award,
  Download,
  FileJson,
  LogOut,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useAppState } from "@/lib/appState";
import {
  BipaBadge,
  GlassCard,
  OutlinedGlassButton,
  PrimaryGlowButton,
} from "../shared/MotionPrimitives";

const RADAR_METRICS = [
  { label: "Mobility", value: 86 },
  { label: "Stability", value: 82 },
  { label: "Endurance", value: 90 },
  { label: "Strength", value: 84 },
  { label: "Form Score", value: 94 },
];

const WORKOUT_HISTORY = [
  { id: "w1", date: "Dec 19, 2026", exercise: "Squats", reps: "4 × 15", accuracy: "95.2%", notes: "Clean depth across all sets" },
  { id: "w2", date: "Dec 17, 2026", exercise: "Push-ups", reps: "3 × 14", accuracy: "91.8%", notes: "Minor elbow flare late Set 3" },
  { id: "w3", date: "Dec 15, 2026", exercise: "Planks", reps: "3 × 60s", accuracy: "96.4%", notes: "Neutral pelvic alignment" },
  { id: "w4", date: "Dec 13, 2026", exercise: "Pull-ups", reps: "4 × 7", accuracy: "89.5%", notes: "Zero kipping detected" },
];

export function ProfilePage() {
  const {
    user,
    bipa,
    grantBipaConsent,
    revokeBipaAndPurge,
    purgeLog,
    signOut,
  } = useAppState();
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [confirmPurge, setConfirmPurge] = useState(false);

  const handleDownloadJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      athlete: user,
      biomechanicalRadar: RADAR_METRICS,
      workouts: WORKOUT_HISTORY,
      bipaConsent: bipa,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "fitsphere-kinematic-passport.json";
    a.click();
    URL.revokeObjectURL(url);
    setExportNotice("JSON kinematic report downloaded locally.");
    setTimeout(() => setExportNotice(null), 3500);
  };

  const handlePrintPdf = () => {
    setExportNotice("Opened browser print dialog for PDF report export.");
    if (typeof window !== "undefined") window.print();
    setTimeout(() => setExportNotice(null), 3500);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      {/* Bio Header: Kinematic Passport */}
      <GlassCard strong className="flex flex-col justify-between gap-5 p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl bg-teal-azure text-xl font-extrabold text-white shadow-teal-glow">
            MP
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-extrabold text-slateNavy sm:text-2xl">{user.name}</h1>
              <span className="rounded-full bg-brand-gradient px-3 py-0.5 text-[11px] font-bold text-white">
                {user.tier}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-azureWash px-2.5 py-0.5 text-[11px] font-bold text-azureDeep">
                <Award className="h-3 w-3" /> Global #{user.globalRank}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slateGray">
              {user.handle} • {user.email} • Kinematic Passport
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center">
          <div className="glass-subtle rounded-2xl px-4 py-2.5 text-center">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slateGray">Lifetime Reps</div>
            <div className="tabular-nums text-lg font-extrabold text-slateNavy">
              {user.lifetimeReps.toLocaleString()}
            </div>
          </div>
          <div className="glass-subtle rounded-2xl px-4 py-2.5 text-center">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slateGray">Est. Tonnage</div>
            <div className="tabular-nums text-lg font-extrabold text-vitalityTeal">
              {(user.lifetimeTonnageKg / 1000).toFixed(1)}t
            </div>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="glass-subtle col-span-2 flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slateGray hover:text-formError sm:col-span-1"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </GlassCard>

      {exportNotice && (
        <div role="status" className="rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 text-xs font-semibold text-vitalityTeal">
          {exportNotice}
        </div>
      )}

      {/* Radar Chart + BIPA Panel */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 5-Axis Biomechanical Radar Chart */}
        <GlassCard className="p-6 lg:col-span-6">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slateNavy">Biomechanical Radar Profile</h2>
              <p className="text-xs text-slateGray">5-axis composite rating normalized from last 30 days</p>
            </div>
            <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-vitalityTeal tabular-nums">
              Avg 87.2
            </span>
          </div>

          <div className="flex justify-center py-2">
            <RadarChartSvg metrics={RADAR_METRICS} />
          </div>

          <div className="mt-2 grid grid-cols-5 gap-2 text-center">
            {RADAR_METRICS.map((m) => (
              <div key={m.label} className="glass-subtle rounded-xl py-2">
                <div className="tabular-nums text-sm font-extrabold text-slateNavy">{m.value}</div>
                <div className="text-[10px] font-medium text-slateGray">{m.label}</div>
              </div>
            ))}
          </div>
        </GlassCard>

        {/* BIPA Consent Toggle & Data Export Panel */}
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
                <span>Consent Timestamp</span>
                <strong className="tabular-nums text-slateNavy">
                  {bipa.grantedAt ? new Date(bipa.grantedAt).toLocaleDateString() : "None"}
                </strong>
              </div>
              <div className="flex justify-between">
                <span>Raw Video Storage</span>
                <strong className="text-formPass">0 KB (Ephemeral RAM)</strong>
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
                <PrimaryGlowButton className="w-full text-xs" onClick={() => grantBipaConsent(user.name)}>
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
      </div>

      {/* Workout History Log */}
      <GlassCard className="p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slateNavy">Workout History Log</h2>
            <p className="text-xs text-slateGray">Derived kinematic summaries with zero stored video</p>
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
                <th className="pb-3">Biomechanical Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {WORKOUT_HISTORY.map((row) => (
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
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>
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

  const dataPoly = metrics
    .map((m, i) => ptFor(i, m.value).join(","))
    .join(" ");

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="5-axis biomechanical radar chart">
      {/* Concentric rings */}
      {[25, 50, 75, 100].map((lvl) => (
        <polygon
          key={lvl}
          points={metrics.map((_, i) => ptFor(i, lvl).join(",")).join(" ")}
          fill="none"
          stroke="rgba(148, 163, 184, 0.28)"
          strokeWidth="1"
        />
      ))}

      {/* Axis spokes & labels */}
      {metrics.map((m, i) => {
        const [x, y] = ptFor(i, 100);
        const [lx, ly] = ptFor(i, 122);
        return (
          <g key={m.label}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(148, 163, 184, 0.28)" strokeWidth="1" />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#475569"
              fontSize="11"
              fontWeight="700"
            >
              {m.label}
            </text>
          </g>
        );
      })}

      {/* Data polygon */}
      <polygon
        points={dataPoly}
        fill="rgba(13, 148, 136, 0.18)"
        stroke="#0D9488"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {metrics.map((m, i) => {
        const [px, py] = ptFor(i, m.value);
        return (
          <circle
            key={m.label}
            cx={px}
            cy={py}
            r="4.5"
            fill="#FFFFFF"
            stroke="#0D9488"
            strokeWidth="2.5"
          />
        );
      })}
    </svg>
  );
}
