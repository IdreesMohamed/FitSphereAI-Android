"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import {
  Activity,
  Camera,
  Cast,
  CheckCircle2,
  Eye,
  Hand,
  Infinity as InfinityIcon,
  Pause,
  Play,
  RotateCcw,
  Target,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  BothHandsGestureDetector,
  EXERCISE_PRESETS,
  FivePhaseRepFsm,
  LANDMARK,
  Landmark3D,
  LandmarkSmoother,
  SKELETON_CONNECTIONS,
  computeBilateralAsymmetryPct,
  computeJointAngleDeg,
  computeKneeValgusIndex,
  evaluateFramingAndView,
  type CameraViewAngle,
  type JointStatus,
} from "@/lib/biomechanics";
import { WebVoiceCoach } from "@/lib/voiceCoach";
import { WearableCastClient } from "@/lib/castingClient";
import { useAppState } from "@/lib/appState";
import { EXERCISE_LIST, EXERCISE_SPECS } from "@/lib/exercises";
import { BipaConsentModal } from "../BipaConsentModal";
import {
  AnglePill,
  AriaLiveAnnouncer,
  BipaBadge,
  FormScoreRing,
  GlassCard,
  RepCounterBadge,
  STATUS_HEX,
  VoiceCoachOrb,
} from "../shared/MotionPrimitives";
import { SkeletonCanvas, type SimulatedTelemetry } from "../shared/SkeletonCanvas";

interface DeviationEntry {
  id: number;
  time: string;
  message: string;
  severity: JointStatus;
}

export function LiveHudStudioPage() {
  const {
    selectedExercise,
    setSelectedExercise,
    studioMode,
    setStudioMode,
    bipa,
    grantBipaConsent,
    highContrastSkeleton,
    setHighContrastSkeleton,
    voiceMuted,
    setVoiceMuted,
  } = useAppState();

  const spec = EXERCISE_SPECS[selectedExercise];

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const smootherRef = useRef(new LandmarkSmoother(0.35, 0.15));
  const fsmRef = useRef(new FivePhaseRepFsm(EXERCISE_PRESETS.squat));
  const gestureRef = useRef(new BothHandsGestureDetector(2000));
  const castRef = useRef(new WearableCastClient());
  const voiceRef = useRef<WebVoiceCoach | null>(null);

  const [sourceMode, setSourceMode] = useState<"demo" | "camera">("demo");
  const [showConsent, setShowConsent] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [scenario, setScenario] = useState<"optimal" | "warning" | "error">("optimal");
  const [speakingCue, setSpeakingCue] = useState(false);
  const [ariaMessage, setAriaMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [castingConnected, setCastingConnected] = useState(false);
  const [viewAngle, setViewAngle] = useState<CameraViewAngle>("FRONT");
  const [framingToast, setFramingToast] = useState<string | null>(null);
  const [handsHoldPct, setHandsHoldPct] = useState(0);

  const [reps, setReps] = useState(0);
  const [holdSec, setHoldSec] = useState(0);
  const [rejectedReps, setRejectedReps] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [targetCount, setTargetCount] = useState(spec.defaultTargetReps);
  const [tel, setTel] = useState<SimulatedTelemetry>({
    primaryLabel: "Knee",
    primaryAngle: 91,
    secondaryLabel: "Hip",
    secondaryAngle: 88,
    metricLabel: "Valgus Idx",
    metricValue: "0.04",
    formScore: 95,
    phase: spec.fsmPhases[0],
    status: "OPTIMAL",
    repCount: 0,
    holdSeconds: 0,
  });
  const [logs, setLogs] = useState<DeviationEntry[]>([
    {
      id: 1,
      time: "00:02",
      message: `${spec.name} tracking armed — ${spec.landmarks}`,
      severity: "OPTIMAL",
    },
  ]);

  const appendLog = (message: string, severity: JointStatus) => {
    const t = `${String(Math.floor(elapsedSec / 60)).padStart(2, "0")}:${String(elapsedSec % 60).padStart(2, "0")}`;
    setLogs((prev) => [{ id: Date.now() + Math.random(), time: t, message, severity }, ...prev.slice(0, 6)]);
  };

  // Reset metrics on exercise switch
  useEffect(() => {
    setReps(0);
    setHoldSec(0);
    setRejectedReps(0);
    setTargetCount(spec.defaultTargetReps);
    setLogs([
      {
        id: Date.now(),
        time: "00:00",
        message: `Switched to ${spec.name} (${spec.category}).`,
        severity: "OPTIMAL",
      },
    ]);
    setAriaMessage(`${spec.name} selected. ${spec.coachingCue}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedExercise]);

  useEffect(() => {
    if (isPaused) return;
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [isPaused]);

  useEffect(() => {
    voiceRef.current = new WebVoiceCoach(
      (cmd) => {
        if (cmd === "PAUSE") setIsPaused(true);
        if (cmd === "RESUME") setIsPaused(false);
        if (cmd === "NEXT_SET") {
          setReps(0);
          setHoldSec(0);
          setRejectedReps(0);
          fsmRef.current.reset();
        }
      },
      (speaking) => setSpeakingCue(speaking)
    );
    return () => {
      voiceRef.current?.dispose();
      castRef.current.disconnect();
    };
  }, []);

  const toggleCasting = () => {
    if (castingConnected) {
      castRef.current.disconnect();
      setCastingConnected(false);
      appendLog("Smart TV / Wearable cast disconnected.", "OPTIMAL");
      return;
    }
    const sessionId = `studio-${selectedExercise}`;
    castRef.current.connect(sessionId, undefined, (ok) => {
      setCastingConnected(ok);
      appendLog(
        ok ? `Casting live telemetry to session "${sessionId}".` : "Cast relay offline — continuing locally.",
        ok ? "OPTIMAL" : "MINOR_DEVIATION"
      );
    });
  };

  // Optional live webcam MediaPipe Pose overlay
  useEffect(() => {
    if (sourceMode !== "camera" || !bipa.granted) return;

    let stream: MediaStream | null = null;
    let cancelled = false;
    setErrorMsg(null);

    async function bootstrap() {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm"
        );
        const landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numPoses: 1,
        });
        if (cancelled) {
          landmarker.close();
          return;
        }
        landmarkerRef.current = landmarker;

        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        if (!voiceMuted) voiceRef.current?.startListening();
        renderLoop();
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? `${err.message} — Demo Mode remains available.`
            : "Camera initialization failed."
        );
      }
    }

    function renderLoop() {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const landmarker = landmarkerRef.current;

      if (!isPaused && video && canvas && landmarker && video.readyState >= 2) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          const nowMs = performance.now();
          const result = landmarker.detectForVideo(video, nowMs);
          const raw = result.landmarks?.[0] as Landmark3D[] | undefined;

          if (raw && raw.length === 33) {
            const lm = smootherRef.current.smooth(raw);
            // 360° Positioning & Framing Assistant
            const framing = evaluateFramingAndView(lm);
            setViewAngle(framing.viewAngle);
            setFramingToast(framing.toastMessage);

            // Hands-Free Both-Hands-Raised 2.0s Gesture Control
            const gesture = gestureRef.current.update(lm, nowMs);
            setHandsHoldPct(Math.round(gesture.progress * 100));
            if (gesture.fired) {
              appendLog("Hands-free gesture detected — set completed & saved.", "OPTIMAL");
              setAriaMessage("Set complete. Starting rest timer.");
              castRef.current.emit({
                type: "SET_COMPLETE",
                exercise: spec.name,
                reps: fsmRef.current.process(170, nowMs).completedReps,
                formScore: 95,
                phase: "Complete",
                hapticPattern: "REP_SUCCESS",
                timestampMs: nowMs,
              });
              gestureRef.current.reset();
            }

            const lKnee = computeJointAngleDeg(lm[LANDMARK.LEFT_HIP], lm[LANDMARK.LEFT_KNEE], lm[LANDMARK.LEFT_ANKLE]);
            const rKnee = computeJointAngleDeg(lm[LANDMARK.RIGHT_HIP], lm[LANDMARK.RIGHT_KNEE], lm[LANDMARK.RIGHT_ANKLE]);
            const lHip = computeJointAngleDeg(lm[LANDMARK.LEFT_SHOULDER], lm[LANDMARK.LEFT_HIP], lm[LANDMARK.LEFT_KNEE]);
            const avgKnee = (lKnee + rKnee) / 2;
            const valgus = Math.max(
              computeKneeValgusIndex(lm[LANDMARK.LEFT_HIP], lm[LANDMARK.LEFT_KNEE], lm[LANDMARK.LEFT_ANKLE]),
              computeKneeValgusIndex(lm[LANDMARK.RIGHT_HIP], lm[LANDMARK.RIGHT_KNEE], lm[LANDMARK.RIGHT_ANKLE])
            );
            const asym = computeBilateralAsymmetryPct(lKnee, rKnee);
            const st: JointStatus = valgus > 0.18 || asym > 10 ? "MAJOR_ERROR" : valgus > 0.13 ? "MINOR_DEVIATION" : "OPTIMAL";

            const fsmRes = fsmRef.current.process(avgKnee, nowMs);
            setReps(fsmRes.completedReps);
            setRejectedReps(fsmRes.rejectedReps);
            setTel({
              primaryLabel: "Knee",
              primaryAngle: avgKnee,
              secondaryLabel: "Hip",
              secondaryAngle: lHip,
              metricLabel: "Valgus",
              metricValue: valgus.toFixed(2),
              formScore: st === "OPTIMAL" ? 95 : st === "MINOR_DEVIATION" ? 77 : 58,
              phase: fsmRes.phase,
              status: st,
              repCount: fsmRes.completedReps,
              holdSeconds: 0,
            });

            ctx.lineCap = "round";
            ctx.lineWidth = highContrastSkeleton ? 4.5 : 2.5;
            ctx.strokeStyle = highContrastSkeleton ? "#0F172A" : st === "OPTIMAL" ? "#0D9488" : STATUS_HEX[st];
            for (const [s, e] of SKELETON_CONNECTIONS) {
              const p1 = lm[s];
              const p2 = lm[e];
              if ((p1.visibility ?? 1) < 0.15 || (p2.visibility ?? 1) < 0.15) continue;
              ctx.beginPath();
              ctx.moveTo(p1.x * canvas.width, p1.y * canvas.height);
              ctx.lineTo(p2.x * canvas.width, p2.y * canvas.height);
              ctx.stroke();
            }
          }
        }
      }
      rafRef.current = requestAnimationFrame(renderLoop);
    }

    bootstrap();
    return () => {
      cancelled = true;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      stream?.getTracks().forEach((t) => t.stop());
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
      voiceRef.current?.stopListening();
    };
  }, [sourceMode, bipa.granted, highContrastSkeleton, isPaused, voiceMuted]);

  const handleDemoTelemetry = (t: SimulatedTelemetry) => {
    if (sourceMode !== "demo") return;
    setTel(t);
    if (spec.isStaticHold) setHoldSec(t.holdSeconds);
  };

  const handleDemoRep = (count: number) => {
    if (sourceMode !== "demo") return;
    if (scenario === "error") {
      setRejectedReps((r) => r + 1);
      const errName = spec.formErrors[0]?.name ?? "Form Deviation";
      appendLog(`${errName} detected — rep gated out.`, "MAJOR_ERROR");
      setAriaMessage(`Warning: ${errName}`);
    } else {
      setReps(count);
      appendLog(`${spec.name} rep ${count} validated (${Math.round(tel.formScore)}%).`, scenario === "warning" ? "MINOR_DEVIATION" : "OPTIMAL");
      setAriaMessage(`Rep ${count} complete.`);
      castRef.current.emit({
        type: "HUD_UPDATE",
        exercise: spec.name,
        reps: count,
        formScore: Math.round(tel.formScore),
        phase: tel.phase,
        hapticPattern: "REP_SUCCESS",
        timestampMs: Date.now(),
      });
    }
    if (!voiceMuted) {
      setSpeakingCue(true);
      setTimeout(() => setSpeakingCue(false), 1400);
    }
  };

  const currentValue = spec.isStaticHold ? holdSec : reps;
  const challengePct = Math.min(100, Math.round((currentValue / Math.max(1, targetCount)) * 100));
  const timerStr = `${String(Math.floor(elapsedSec / 60)).padStart(2, "0")}:${String(elapsedSec % 60).padStart(2, "0")}`;

  const resetStudio = () => {
    setReps(0);
    setHoldSec(0);
    setRejectedReps(0);
    setElapsedSec(0);
    fsmRef.current.reset();
    setAriaMessage("Session reset.");
  };

  const toggleCamera = () => {
    if (sourceMode === "camera") {
      setSourceMode("demo");
      return;
    }
    if (!bipa.granted) {
      setShowConsent(true);
      return;
    }
    setSourceMode("camera");
  };

  return (
    <div className="space-y-4 pb-8">
      <AriaLiveAnnouncer message={ariaMessage} />

      {showConsent && (
        <BipaConsentModal
          onAccept={(sig) => {
            grantBipaConsent(sig);
            setShowConsent(false);
            setSourceMode("camera");
          }}
          onDecline={() => setShowConsent(false)}
        />
      )}

      {/* Header + Dual Mode Switcher */}
      <div className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-extrabold tracking-tight text-slateNavy sm:text-2xl">
              AI Motion Studio
            </h1>
            <BipaBadge label={sourceMode === "camera" ? "Live RAM Pose" : "60 FPS Sim HUD"} compact />
          </div>
          <p className="mt-0.5 text-xs text-slateGray">
            {spec.name} • {spec.category} • Timer{" "}
            <span className="tabular-nums font-semibold text-vitalityTeal">{timerStr}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Dual Studio Modes */}
          <div className="glass-subtle inline-flex rounded-full p-1" role="tablist" aria-label="Studio mode">
            <button
              type="button"
              role="tab"
              aria-selected={studioMode === "practice"}
              onClick={() => setStudioMode("practice")}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition ${
                studioMode === "practice"
                  ? "bg-white text-slateNavy shadow-sm"
                  : "text-slateGray hover:text-slateNavy"
              }`}
            >
              <InfinityIcon className="h-3.5 w-3.5 text-vitalityTeal" />
              Practice
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={studioMode === "challenge"}
              onClick={() => setStudioMode("challenge")}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition ${
                studioMode === "challenge"
                  ? "bg-white text-slateNavy shadow-sm"
                  : "text-slateGray hover:text-slateNavy"
              }`}
            >
              <Target className="h-3.5 w-3.5 text-azureSky" />
              Set Challenge
            </button>
          </div>

          <button
            type="button"
            onClick={toggleCamera}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-xs font-bold transition ${
              sourceMode === "camera"
                ? "bg-brand-gradient text-white shadow-teal-glow"
                : "glass-card-strong text-slateNavy hover:border-vitalityTeal/50"
            }`}
          >
            <Camera className="h-4 w-4" />
            {sourceMode === "camera" ? "Camera On" : "Use Camera"}
          </button>

          <button
            type="button"
            onClick={toggleCasting}
            aria-pressed={castingConnected}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition ${
              castingConnected
                ? "bg-azureWash text-azureDeep ring-1 ring-azureSky/40"
                : "glass-card-strong text-slateGray hover:text-slateNavy"
            }`}
            title="Cast Rep Count & Form Score to Smart TV or Wear OS Watch"
          >
            <Cast className="h-4 w-4" />
            <span className="hidden sm:inline">{castingConnected ? "Casting Live" : "Cast TV"}</span>
          </button>

          <button
            type="button"
            onClick={() => setHighContrastSkeleton(!highContrastSkeleton)}
            aria-pressed={highContrastSkeleton}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition ${
              highContrastSkeleton
                ? "bg-slateNavy text-white"
                : "glass-card-strong text-slateGray hover:text-slateNavy"
            }`}
          >
            <Eye className="h-4 w-4" />
            <span className="hidden sm:inline">Contrast</span>
          </button>
        </div>
      </div>

      {/* 6-EXERCISE SELECTION CAROUSEL */}
      <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1" role="tablist" aria-label="Choose exercise module">
        {EXERCISE_LIST.map((item) => {
          const active = selectedExercise === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedExercise(item.id)}
              style={
                active
                  ? undefined
                  : { backgroundColor: item.pastelHex, color: item.pastelTextHex, borderColor: "rgba(255,255,255,0.8)" }
              }
              className={`min-h-[56px] shrink-0 rounded-2xl border px-4 py-2 text-left transition ${
                active
                  ? "border-vitalityTeal/50 bg-brand-gradient text-white shadow-teal-glow"
                  : "shadow-glass-card hover:-translate-y-0.5"
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold">{item.name}</span>
                {item.isStaticHold && (
                  <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${active ? "bg-white/25 text-white" : "bg-white/75 text-slateNavy"}`}>
                    Hold
                  </span>
                )}
              </div>
              <div className={`text-[10px] font-medium ${active ? "text-teal-50" : "opacity-80"}`}>
                {item.pastelGroup} · {item.targetJoints.slice(0, 2).join("/")}
              </div>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-formError">
          {errorMsg}
        </div>
      )}

      {/* Set Challenge Progress Banner */}
      {studioMode === "challenge" && (
        <GlassCard className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-slateNavy">
              <Target className="h-4 w-4 text-azureSky" />
              Set Challenge Target: {targetCount} {spec.isStaticHold ? "seconds" : "clean reps"}
            </div>
            <div className="flex items-center gap-2">
              <span className="tabular-nums font-bold text-vitalityTeal">
                {currentValue} / {targetCount} ({challengePct}%)
              </span>
              {challengePct >= 100 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-formPass">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                </span>
              )}
            </div>
          </div>
          <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-slate-100">
            <motion.div
              className="h-full rounded-full bg-brand-gradient"
              animate={{ width: `${challengePct}%` }}
              transition={{ duration: 0.35 }}
            />
          </div>
        </GlassCard>
      )}

      {/* MAIN SPLIT WORKSPACE */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Viewport (60%) */}
        <div className="lg:col-span-7">
          <GlassCard strong className="overflow-hidden p-2.5 sm:p-3">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-100">
              {sourceMode === "camera" ? (
                <>
                  <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
                  <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
                </>
              ) : (
                <SkeletonCanvas
                  exercise={selectedExercise}
                  playing={!isPaused}
                  highContrast={highContrastSkeleton}
                  formScenario={scenario}
                  onTelemetry={handleDemoTelemetry}
                  onRepCompleted={handleDemoRep}
                  label={`Live skeleton coaching for ${spec.name}`}
                />
              )}

              {/* Floating Angle Pills + 360° View Badge */}
              <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-2">
                <AnglePill joint={tel.primaryLabel} angleDeg={tel.primaryAngle} status={tel.status} />
                <AnglePill joint={tel.secondaryLabel} angleDeg={tel.secondaryAngle} status={tel.status} />
                <span className="rounded-full border border-slate-200 bg-white/90 px-2.5 py-1 text-[10px] font-bold text-slateGray shadow-sm backdrop-blur-md">
                  360° {viewAngle}
                </span>
              </div>

              {/* 360° Framing Toast Assistant */}
              {framingToast && (
                <div
                  role="alert"
                  className="absolute left-1/2 top-14 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50/95 px-4 py-1.5 text-xs font-bold text-formWarn shadow-md"
                >
                  {framingToast}
                </div>
              )}

              {/* Hands-Free Both-Hands-Raised 2.0s Gesture Progress */}
              {handsHoldPct > 0 && (
                <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-xs font-bold text-vitalityTeal shadow-lg">
                  <Hand className="h-4 w-4" />
                  <span>Hold hands up to end set ({handsHoldPct}%)</span>
                </div>
              )}

              {/* Animated Circular Voice Coach Orb */}
              <div className="absolute right-3 top-3 flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/90 p-1 pr-2.5 shadow-sm backdrop-blur-md">
                <VoiceCoachOrb
                  active={speakingCue}
                  muted={voiceMuted}
                  onClick={() => {
                    if (voiceMuted) {
                      setVoiceMuted(false);
                    } else {
                      setSpeakingCue(true);
                      voiceRef.current?.speakCue(spec.shortCue, true);
                      setTimeout(() => setSpeakingCue(false), 1600);
                    }
                  }}
                />
                <span className="hidden text-[11px] font-bold text-slateNavy sm:inline">
                  {voiceMuted ? "Muted" : speakingCue ? spec.shortCue : "Coach Orb"}
                </span>
              </div>

              {/* Bottom Controls inside Viewport */}
              <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2">
                {sourceMode === "demo" && (
                  <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur-md">
                    {(["optimal", "warning", "error"] as const).map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => setScenario(sc)}
                        className={`min-h-[32px] rounded-full px-3 text-[11px] font-bold transition ${
                          scenario === sc
                            ? sc === "optimal"
                              ? "bg-emerald-50 text-formPass"
                              : sc === "warning"
                              ? "bg-amber-50 text-formWarn"
                              : "bg-red-50 text-formError"
                            : "text-slateGray hover:text-slateNavy"
                        }`}
                      >
                        {sc === "optimal" ? "Pass" : sc === "warning" ? "Warn" : "Error"}
                      </button>
                    ))}
                  </div>
                )}

                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsPaused((p) => !p)}
                    aria-label={isPaused ? "Resume coaching" : "Pause coaching"}
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slateNavy shadow-sm transition hover:border-vitalityTeal"
                  >
                    {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setVoiceMuted(!voiceMuted)}
                    aria-label={voiceMuted ? "Unmute voice coach" : "Mute voice coach"}
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slateNavy shadow-sm transition hover:border-vitalityTeal"
                  >
                    {voiceMuted ? <VolumeX className="h-4 w-4 text-formWarn" /> : <Volume2 className="h-4 w-4 text-vitalityTeal" />}
                  </button>
                  <button
                    type="button"
                    onClick={resetStudio}
                    aria-label="Reset session"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slateNavy shadow-sm transition hover:border-vitalityTeal"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* 5-Phase FSM Indicator */}
            <div className="mt-3 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-3">
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slateGray">
                <span>{spec.name} FSM State Machine</span>
                <span className="font-bold text-vitalityTeal">{tel.phase}</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {spec.fsmPhases.map((p) => {
                  const active = tel.phase.toLowerCase().includes(p.toLowerCase().split(" ")[0]);
                  return (
                    <div
                      key={p}
                      className={`rounded-lg px-1.5 py-2 text-center text-[10px] font-bold transition-all sm:text-[11px] ${
                        active
                          ? "bg-brand-gradient text-white shadow-sm"
                          : "bg-white text-slateGray border border-slate-200/70"
                      }`}
                    >
                      {p}
                    </div>
                  );
                })}
              </div>
            </div>
          </GlassCard>
        </div>

        {/* Right Telemetry Panel (40%) */}
        <div className="space-y-4 lg:col-span-5">
          {/* Rep Counter + Form Ring */}
          <GlassCard strong className="p-5">
            <div className="flex items-center justify-around gap-4">
              <RepCounterBadge
                reps={currentValue}
                label={spec.isStaticHold ? "HOLD SEC" : "VALID REPS"}
                suffix={spec.isStaticHold ? "s" : ""}
                size="lg"
              />
              <FormScoreRing score={tel.formScore} size={114} strokeWidth={10} label="Form Score" palette="status" />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
              <div className="glass-subtle rounded-xl p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slateGray">Gated Out</div>
                <div className={`tabular-nums mt-0.5 text-lg font-extrabold ${rejectedReps > 0 ? "text-formError" : "text-slateNavy"}`}>
                  {rejectedReps}
                </div>
              </div>
              <div className="glass-subtle rounded-xl p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slateGray">{tel.metricLabel}</div>
                <div className="tabular-nums mt-0.5 text-lg font-extrabold text-azureSky">{tel.metricValue}</div>
              </div>
              <div className="glass-subtle rounded-xl p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slateGray">Peak Rule</div>
                <div className="mt-1 truncate text-[11px] font-bold text-slateNavy">{spec.peakRule}</div>
              </div>
            </div>
          </GlassCard>

          {/* Voice Guidance & Error Rules */}
          <GlassCard className="space-y-3 p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slateNavy">
                <Activity className="h-4 w-4 text-vitalityTeal" />
                Active Biomechanical Rules
              </h2>
              <span className="text-[11px] font-medium text-slateGray">{spec.difficulty}</span>
            </div>

            <div className="rounded-xl border border-teal-100 bg-teal-50/70 p-3 text-xs font-medium text-slateNavy">
              <span className="font-bold text-vitalityTeal">Voice Cue: </span>
              &ldquo;{spec.coachingCue}&rdquo;
            </div>

            <div className="space-y-2">
              {spec.formErrors.map((err) => (
                <div key={err.name} className="glass-subtle flex items-start justify-between gap-2 rounded-xl px-3 py-2 text-xs">
                  <span className="font-bold text-slateNavy">{err.name}</span>
                  <span className="text-right text-[11px] text-slateGray">{err.rule}</span>
                </div>
              ))}
            </div>
          </GlassCard>

          {/* Deviation Log Feed */}
          <GlassCard className="p-5">
            <h2 className="mb-2.5 text-sm font-bold text-slateNavy">Live Coaching Stream</h2>
            <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
              {logs.map((entry) => (
                <div key={entry.id} className="glass-subtle flex items-start gap-2.5 rounded-xl px-3 py-2 text-xs">
                  <span
                    className="mt-1 h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: STATUS_HEX[entry.severity] }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="m-0 text-slateNavy">{entry.message}</p>
                    <span className="tabular-nums text-[10px] text-slateGray">{entry.time}</span>
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
