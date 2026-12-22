"use client";

import React, { useEffect, useRef } from "react";
import type { ExerciseId } from "@/lib/appState";
import type { JointStatus } from "@/lib/biomechanics";
import { STATUS_HEX } from "./MotionPrimitives";

export interface SimulatedTelemetry {
  primaryLabel: string;
  primaryAngle: number;
  secondaryLabel: string;
  secondaryAngle: number;
  metricLabel: string;
  metricValue: string;
  formScore: number;
  phase: string;
  status: JointStatus;
  repCount: number;
  holdSeconds: number;
}

interface SkeletonCanvasProps {
  exercise?: ExerciseId;
  className?: string;
  playing?: boolean;
  highContrast?: boolean;
  formScenario?: "optimal" | "warning" | "error";
  showPills?: boolean;
  compact?: boolean;
  onTelemetry?: (t: SimulatedTelemetry) => void;
  onRepCompleted?: (total: number) => void;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
  label?: string;
}

interface Pt {
  x: number;
  y: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Calm Porcelain Light-Mode Skeleton Renderer supporting all 6 biomechanical exercises.
 * Uses soft rounded joints and smooth 2px vector paths in Teal (#0D9488) & Emerald (#16A34A)
 * with 300ms ease-out spring damping to eliminate jitter.
 */
export function SkeletonCanvas({
  exercise = "squats",
  className = "",
  playing = true,
  highContrast = false,
  formScenario = "optimal",
  showPills = true,
  compact = false,
  onTelemetry,
  onRepCompleted,
  onCanvasReady,
  label = "Anonymized biomechanical skeleton tracking preview",
}: SkeletonCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothedRef = useRef<Record<string, Pt> | null>(null);
  const repCountRef = useRef(0);
  const prevDepthRef = useRef(0);
  const cycleStateRef = useRef<"down" | "up">("down");
  const lastEmitRef = useRef(0);
  const holdAccRef = useRef(0);
  const timeAccRef = useRef(0);

  const exRef = useRef(exercise);
  const playRef = useRef(playing);
  const hcRef = useRef(highContrast);
  const scenRef = useRef(formScenario);
  const pillsRef = useRef(showPills);
  const compactRef = useRef(compact);
  const telRef = useRef(onTelemetry);
  const repCbRef = useRef(onRepCompleted);

  if (exRef.current !== exercise) {
    exRef.current = exercise;
    smoothedRef.current = null;
    repCountRef.current = 0;
    holdAccRef.current = 0;
    timeAccRef.current = 0;
    cycleStateRef.current = "down";
  }

  playRef.current = playing;
  hcRef.current = highContrast;
  scenRef.current = formScenario;
  pillsRef.current = showPills;
  compactRef.current = compact;
  telRef.current = onTelemetry;
  repCbRef.current = onRepCompleted;

  useEffect(() => {
    onCanvasReady?.(canvasRef.current);
    return () => onCanvasReady?.(null);
  }, [onCanvasReady]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    function frame(now: number) {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(frame);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const tw = Math.max(80, Math.round(rect.width * dpr));
      const th = Math.max(80, Math.round(rect.height * dpr));
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        rafId = requestAnimationFrame(frame);
        return;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const w = rect.width;
      const h = rect.height;

      // Calm Porcelain light canvas backdrop
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.35, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
      bg.addColorStop(0, "#FFFFFF");
      bg.addColorStop(1, "#F1F5F9");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Ultra-soft alignment grid
      ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
      ctx.lineWidth = 1;
      const step = compactRef.current ? 24 : 32;
      for (let x = step; x < w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = step; y < h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const ex = exRef.current;
      const scen = scenRef.current;
      const speed = ex === "jumpingJacks" ? 2.6 : ex === "pullups" ? 1.5 : 1.8;
      if (playRef.current) {
        timeAccRef.current += dt * speed;
        if (ex === "planks" && scen !== "error") {
          holdAccRef.current += dt;
        }
      }

      const depth = (1 - Math.cos(timeAccRef.current)) * 0.5;
      const prevD = prevDepthRef.current;
      prevDepthRef.current = depth;

      if (playRef.current && ex !== "planks") {
        if (cycleStateRef.current === "down" && depth > 0.92) {
          cycleStateRef.current = "up";
        } else if (cycleStateRef.current === "up" && depth < 0.08) {
          cycleStateRef.current = "down";
          repCountRef.current += 1;
          repCbRef.current?.(repCountRef.current);
        }
      }

      // Compute pose keypoints & telemetry per exercise
      const { pts, segments, tel, pills } = buildExercisePose(ex, w, h, depth, prevD, scen, holdAccRef.current, repCountRef.current);

      // Smooth 300ms ease-out damping
      const alpha = 1 - Math.exp(-dt * 11);
      if (!smoothedRef.current) {
        smoothedRef.current = pts;
      } else {
        for (const k of Object.keys(pts)) {
          const prev = smoothedRef.current[k] ?? pts[k];
          smoothedRef.current[k] = {
            x: lerp(prev.x, pts[k].x, alpha),
            y: lerp(prev.y, pts[k].y, alpha),
          };
        }
      }
      const p = smoothedRef.current;

      // Ground mat line
      ctx.strokeStyle = "rgba(13, 148, 136, 0.22)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const groundY = ex === "pullups" ? h * 0.14 : h * 0.84;
      ctx.moveTo(w * 0.14, groundY);
      ctx.lineTo(w * 0.86, groundY);
      ctx.stroke();

      // Primary skeleton stroke colors (Teal #0D9488 -> Emerald #16A34A or status cue)
      const strokeColor =
        hcRef.current
          ? "#0F172A"
          : tel.status === "OPTIMAL"
          ? "#0D9488"
          : STATUS_HEX[tel.status];
      const haloColor =
        hcRef.current
          ? "rgba(15, 23, 42, 0.16)"
          : tel.status === "OPTIMAL"
          ? "rgba(22, 163, 74, 0.18)"
          : `${STATUS_HEX[tel.status]}22`;

      // Soft ambient vector halo
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = haloColor;
      ctx.lineWidth = hcRef.current ? 10 : 8;
      for (const [a, b] of segments) {
        ctx.beginPath();
        ctx.moveTo(p[a].x, p[a].y);
        ctx.lineTo(p[b].x, p[b].y);
        ctx.stroke();
      }

      // Smooth 2px (or 3.5px high-contrast) vector bones
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = hcRef.current ? 3.5 : 2.5;
      for (const [a, b] of segments) {
        ctx.beginPath();
        ctx.moveTo(p[a].x, p[a].y);
        ctx.lineTo(p[b].x, p[b].y);
        ctx.stroke();
      }
      ctx.restore();

      // Head circle
      const headR = Math.max(9, Math.min(w, h) * 0.05);
      ctx.save();
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = hcRef.current ? 3 : 2.2;
      ctx.beginPath();
      ctx.arc(p.head.x, p.head.y, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Soft rounded joint nodes
      for (const k of Object.keys(p)) {
        if (k === "head") continue;
        const pt = p[k];
        const primary = k.includes("Knee") || k.includes("Hip") || k.includes("Elbow") || k.includes("Shoulder");
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, primary ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = tel.status === "OPTIMAL" ? "#16A34A" : strokeColor;
        ctx.stroke();
      }

      // Floating degree pills
      if (pillsRef.current && !compactRef.current) {
        for (const pill of pills) {
          const anchor = p[pill.anchor];
          if (anchor) {
            drawLightPill(ctx, anchor.x + pill.dx, anchor.y + pill.dy, pill.text, STATUS_HEX[tel.status], w);
          }
        }
      }

      if (telRef.current && now - lastEmitRef.current > 95) {
        lastEmitRef.current = now;
        telRef.current(tel);
      }

      ctx.restore();
      rafId = requestAnimationFrame(frame);
    }

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={label}
      className={`block h-full w-full ${className}`}
    />
  );
}

function drawLightPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  accent: string,
  canvasW: number
) {
  ctx.save();
  ctx.font = "600 11px ui-sans-serif, system-ui, -apple-system, sans-serif";
  const mw = ctx.measureText(text).width;
  const pw = mw + 26;
  const ph = 24;
  const rx = Math.max(8, Math.min(canvasW - pw - 8, x - pw / 2));
  const ry = Math.max(8, y - ph / 2);

  ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
  ctx.strokeStyle = `${accent}66`;
  ctx.lineWidth = 1.4;
  ctx.shadowColor = "rgba(15, 23, 42, 0.08)";
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.roundRect(rx, ry, pw, ph, 999);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(rx + 10, ry + ph / 2, 3, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();

  ctx.fillStyle = "#0F172A";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(text, rx + 18, ry + ph / 2 + 0.5);
  ctx.restore();
}

function buildExercisePose(
  ex: ExerciseId,
  w: number,
  h: number,
  depth: number,
  prevD: number,
  scen: "optimal" | "warning" | "error",
  holdSec: number,
  repCount: number
): {
  pts: Record<string, Pt>;
  segments: Array<[string, string]>;
  tel: SimulatedTelemetry;
  pills: Array<{ anchor: string; dx: number; dy: number; text: string }>;
} {
  const cx = w * 0.5;
  const s = Math.min(w, h) * 0.72;
  const floorY = h * 0.84;

  const status: JointStatus =
    scen === "error" && (depth > 0.35 || ex === "planks")
      ? "MAJOR_ERROR"
      : scen === "warning" && (depth > 0.4 || ex === "planks")
      ? "MINOR_DEVIATION"
      : "OPTIMAL";

  const formScore =
    status === "MAJOR_ERROR" ? 58 : status === "MINOR_DEVIATION" ? 78 : 95;

  const stdSegments: Array<[string, string]> = [
    ["lShoulder", "rShoulder"],
    ["lHip", "rHip"],
    ["lShoulder", "lHip"],
    ["rShoulder", "rHip"],
    ["lShoulder", "lElbow"],
    ["lElbow", "lWrist"],
    ["rShoulder", "rElbow"],
    ["rElbow", "rWrist"],
    ["lHip", "lKnee"],
    ["lKnee", "lAnkle"],
    ["rHip", "rKnee"],
    ["rKnee", "rAnkle"],
  ];

  const goingDown = depth > prevD + 0.001;
  const goingUp = depth < prevD - 0.001;

  if (ex === "pushups") {
    const d = scen === "warning" ? depth * 0.65 : depth;
    const ankle = { x: cx - s * 0.44, y: floorY };
    const wrist = { x: cx + s * 0.36, y: floorY };
    const sag = scen === "error" ? s * 0.095 : scen === "warning" ? s * 0.04 : 0;
    const shoulderY = floorY - s * 0.34 + d * s * 0.2;
    const hipY = lerp(floorY - s * 0.17, shoulderY, 0.52) + sag;
    const hip = { x: cx - s * 0.04, y: hipY };
    const shoulder = { x: cx + s * 0.33, y: shoulderY };
    const elbow = {
      x: cx + s * 0.27 - (scen === "error" ? s * 0.08 : 0),
      y: lerp(wrist.y, shoulder.y, 0.52) - d * s * 0.04,
    };
    const knee = { x: lerp(ankle.x, hip.x, 0.5), y: lerp(ankle.y, hip.y, 0.5) };
    const head = { x: shoulder.x + s * 0.11, y: shoulder.y - s * 0.06 };
    const elbowDeg = lerp(172, scen === "warning" ? 112 : 86, d);
    const hipLineDeg = scen === "error" ? 158 : scen === "warning" ? 168 : 178;

    return {
      pts: { head, lShoulder: shoulder, rShoulder: shoulder, lElbow: elbow, rElbow: elbow, lWrist: wrist, rWrist: wrist, lHip: hip, rHip: hip, lKnee: knee, rKnee: knee, lAnkle: ankle, rAnkle: ankle },
      segments: stdSegments,
      pills: [
        { anchor: "rElbow", dx: 48, dy: -16, text: `Elbow ${Math.round(elbowDeg)}°` },
        { anchor: "lHip", dx: -10, dy: -26, text: `Hip ${hipLineDeg}°` },
      ],
      tel: {
        primaryLabel: "Elbow",
        primaryAngle: elbowDeg,
        secondaryLabel: "Hip Line",
        secondaryAngle: hipLineDeg,
        metricLabel: "Elbow Flare",
        metricValue: scen === "error" ? "81°" : "44°",
        formScore,
        phase: d > 0.85 ? "Chest Low" : goingDown ? "Descent" : goingUp ? "Push" : "Plank",
        status,
        repCount,
        holdSeconds: 0,
      },
    };
  }

  if (ex === "pullups") {
    const barY = h * 0.14;
    const d = scen === "warning" ? depth * 0.6 : depth;
    const kip = scen === "error" ? Math.sin(depth * Math.PI) * s * 0.11 : 0;
    const lWrist = { x: cx - s * 0.22, y: barY };
    const rWrist = { x: cx + s * 0.22, y: barY };
    const pullY = barY + s * 0.34 - d * s * 0.24;
    const lShoulder = { x: cx - s * 0.15, y: pullY };
    const rShoulder = { x: cx + s * 0.15, y: pullY };
    const lElbow = { x: cx - s * 0.24, y: lerp(barY, pullY, 0.52) + d * s * 0.08 };
    const rElbow = { x: cx + s * 0.24, y: lerp(barY, pullY, 0.52) + d * s * 0.08 };
    const lHip = { x: cx - s * 0.1 + kip, y: pullY + s * 0.31 };
    const rHip = { x: cx + s * 0.1 + kip, y: pullY + s * 0.31 };
    const lKnee = { x: lHip.x + kip * 0.6, y: lHip.y + s * 0.22 };
    const rKnee = { x: rHip.x + kip * 0.6, y: rHip.y + s * 0.22 };
    const lAnkle = { x: lKnee.x - kip * 0.3, y: lKnee.y + s * 0.21 };
    const rAnkle = { x: rKnee.x - kip * 0.3, y: rKnee.y + s * 0.21 };
    const head = { x: cx, y: pullY - s * 0.11 };
    const elbowDeg = lerp(172, 68, d);
    const chinClear = Math.round((barY - head.y) / 3);

    return {
      pts: { head, lShoulder, rShoulder, lElbow, rElbow, lWrist, rWrist, lHip, rHip, lKnee, rKnee, lAnkle, rAnkle },
      segments: stdSegments,
      pills: [
        { anchor: "rElbow", dx: 48, dy: 0, text: `Elbow ${Math.round(elbowDeg)}°` },
        { anchor: "lHip", dx: -52, dy: 0, text: scen === "error" ? "Kip Swing" : "Stable Core" },
      ],
      tel: {
        primaryLabel: "Elbow",
        primaryAngle: elbowDeg,
        secondaryLabel: "Chin Clear",
        secondaryAngle: Math.max(0, chinClear + 8),
        metricLabel: "Kip Velocity",
        metricValue: scen === "error" ? "High" : "0.08 m/s",
        formScore,
        phase: d > 0.82 ? "Chin Over Bar" : goingDown ? "Pull" : goingUp ? "Lowering" : "Dead Hang",
        status,
        repCount,
        holdSeconds: 0,
      },
    };
  }

  if (ex === "planks") {
    const breath = Math.sin(depth * Math.PI * 2) * 3;
    const pike = scen === "warning" ? -s * 0.11 : scen === "error" ? s * 0.1 : 0;
    const ankle = { x: cx - s * 0.44, y: floorY };
    const elbow = { x: cx + s * 0.34, y: floorY };
    const wrist = { x: cx + s * 0.46, y: floorY };
    const shoulder = { x: cx + s * 0.33, y: floorY - s * 0.24 + breath * 0.3 };
    const hip = { x: cx - s * 0.05, y: floorY - s * 0.14 + pike + breath };
    const knee = { x: lerp(ankle.x, hip.x, 0.52), y: lerp(ankle.y, hip.y, 0.52) };
    const head = { x: shoulder.x + s * 0.12, y: shoulder.y - s * 0.04 };
    const hipAngle = scen === "warning" ? 156 : scen === "error" ? 202 : 179;

    return {
      pts: { head, lShoulder: shoulder, rShoulder: shoulder, lElbow: elbow, rElbow: elbow, lWrist: wrist, rWrist: wrist, lHip: hip, rHip: hip, lKnee: knee, rKnee: knee, lAnkle: ankle, rAnkle: ankle },
      segments: stdSegments,
      pills: [
        { anchor: "lHip", dx: 0, dy: -28, text: `Hip ${hipAngle}°` },
        { anchor: "lShoulder", dx: 20, dy: -28, text: "Isometric" },
      ],
      tel: {
        primaryLabel: "Hip Line",
        primaryAngle: hipAngle,
        secondaryLabel: "Shoulder",
        secondaryAngle: 91,
        metricLabel: "Hold Timer",
        metricValue: `${Math.floor(holdSec)}s`,
        formScore,
        phase: scen === "warning" ? "Piking Hips" : scen === "error" ? "Sagging Core" : "Hold Active",
        status,
        repCount,
        holdSeconds: Math.floor(holdSec),
      },
    };
  }

  if (ex === "crunches") {
    const d = scen === "warning" ? depth * 0.55 : depth;
    const ankle = { x: cx + s * 0.38, y: floorY };
    const knee = { x: cx + s * 0.2, y: floorY - s * 0.26 };
    const hip = { x: cx + s * 0.02, y: floorY - 4 };
    const angleRad = (lerp(8, 38, d) * Math.PI) / 180;
    const shoulder = { x: hip.x - Math.cos(angleRad) * s * 0.36, y: hip.y - Math.sin(angleRad) * s * 0.36 };
    const head = {
      x: shoulder.x - Math.cos(angleRad + (scen === "error" ? 0.5 : 0.1)) * s * 0.13,
      y: shoulder.y - Math.sin(angleRad + (scen === "error" ? 0.5 : 0.1)) * s * 0.13,
    };
    const elbow = { x: head.x + s * 0.06, y: head.y - s * 0.06 };
    const wrist = { x: head.x + s * 0.02, y: head.y - s * 0.02 };
    const trunkDelta = lerp(6, scen === "warning" ? 19 : 34, d);

    return {
      pts: { head, lShoulder: shoulder, rShoulder: shoulder, lElbow: elbow, rElbow: elbow, lWrist: wrist, rWrist: wrist, lHip: hip, rHip: hip, lKnee: knee, rKnee: knee, lAnkle: ankle, rAnkle: ankle },
      segments: stdSegments,
      pills: [
        { anchor: "lShoulder", dx: -36, dy: -22, text: `Delta ${Math.round(trunkDelta)}°` },
        { anchor: "lKnee", dx: 36, dy: -16, text: "Knee 92°" },
      ],
      tel: {
        primaryLabel: "Trunk Δ",
        primaryAngle: trunkDelta,
        secondaryLabel: "Neck Drift",
        secondaryAngle: scen === "error" ? 24 : 5,
        metricLabel: "Cervical Load",
        metricValue: scen === "error" ? "High" : "Low",
        formScore,
        phase: d > 0.85 ? "Peak Hold" : goingDown ? "Contraction" : goingUp ? "Return" : "Supine",
        status,
        repCount,
        holdSeconds: 0,
      },
    };
  }

  if (ex === "jumpingJacks") {
    const spread = depth;
    const asym = scen === "error" ? s * 0.14 : 0;
    const ankleSpread = s * (0.08 + spread * 0.22);
    const armAngle = lerp(0.18, 2.75, spread);
    const lShoulder = { x: cx - s * 0.14, y: floorY - s * 0.72 };
    const rShoulder = { x: cx + s * 0.14, y: floorY - s * 0.72 };
    const lHip = { x: cx - s * 0.09, y: floorY - s * 0.42 };
    const rHip = { x: cx + s * 0.09, y: floorY - s * 0.42 };
    const lAnkle = { x: cx - ankleSpread, y: floorY - spread * 8 };
    const rAnkle = { x: cx + ankleSpread, y: floorY - spread * 8 };
    const lKnee = { x: lerp(lHip.x, lAnkle.x, 0.5), y: lerp(lHip.y, lAnkle.y, 0.5) };
    const rKnee = { x: lerp(rHip.x, rAnkle.x, 0.5), y: lerp(rHip.y, rAnkle.y, 0.5) };
    const armLen = s * 0.3;
    const lElbow = { x: lShoulder.x - Math.sin(armAngle) * armLen * 0.55, y: lShoulder.y + Math.cos(armAngle) * armLen * 0.55 };
    const lWrist = { x: lShoulder.x - Math.sin(armAngle) * armLen, y: lShoulder.y + Math.cos(armAngle) * armLen };
    const rElbow = { x: rShoulder.x + Math.sin(armAngle) * armLen * 0.55, y: rShoulder.y + Math.cos(armAngle) * armLen * 0.55 + asym * 0.4 };
    const rWrist = { x: rShoulder.x + Math.sin(armAngle) * armLen, y: rShoulder.y + Math.cos(armAngle) * armLen + asym };
    const head = { x: cx, y: lShoulder.y - s * 0.13 };
    const reachDeg = lerp(18, 168, spread);

    return {
      pts: { head, lShoulder, rShoulder, lElbow, rElbow, lWrist, rWrist, lHip, rHip, lKnee, rKnee, lAnkle, rAnkle },
      segments: stdSegments,
      pills: [
        { anchor: "rShoulder", dx: 48, dy: -8, text: `Arm ${Math.round(reachDeg)}°` },
        { anchor: "lAnkle", dx: -46, dy: -12, text: `${(1 + spread * 0.9).toFixed(1)}× Stance` },
      ],
      tel: {
        primaryLabel: "Arm Reach",
        primaryAngle: reachDeg,
        secondaryLabel: "Stance",
        secondaryAngle: 100 + spread * 85,
        metricLabel: "Symmetry",
        metricValue: scen === "error" ? "16% drift" : "2.1% drift",
        formScore,
        phase: spread > 0.85 ? "Overhead" : goingDown ? "Abduction" : goingUp ? "Return" : "Closed",
        status,
        repCount,
        holdSeconds: 0,
      },
    };
  }

  // Default: SQUATS
  const effectiveDepth = scen === "warning" ? depth * 0.68 : depth;
  const hipDrop = effectiveDepth * s * 0.3;
  const stanceW = s * 0.21;
  const valgusPull = effectiveDepth * s * (scen === "error" ? 0.095 : scen === "warning" ? 0.035 : 0.006);
  const lAnkle = { x: cx - stanceW, y: floorY };
  const rAnkle = { x: cx + stanceW, y: floorY };
  const lKnee = { x: cx - stanceW - s * 0.04 * effectiveDepth + valgusPull, y: floorY - s * 0.29 + hipDrop * 0.16 };
  const rKnee = { x: cx + stanceW + s * 0.04 * effectiveDepth - valgusPull, y: floorY - s * 0.29 + hipDrop * 0.16 };
  const hipY = floorY - s * 0.54 + hipDrop;
  const lHip = { x: cx - s * 0.115, y: hipY };
  const rHip = { x: cx + s * 0.115, y: hipY };
  const shoulderY = hipY - s * 0.33 + effectiveDepth * s * (scen === "error" ? 0.08 : 0.04);
  const lShoulder = { x: cx - s * 0.16, y: shoulderY };
  const rShoulder = { x: cx + s * 0.16, y: shoulderY };
  const head = { x: cx, y: shoulderY - s * 0.13 };
  const armReach = effectiveDepth * s * 0.11;
  const lElbow = { x: lShoulder.x - s * 0.05, y: shoulderY + s * 0.14 - armReach };
  const rElbow = { x: rShoulder.x + s * 0.05, y: shoulderY + s * 0.14 - armReach };
  const lWrist = { x: lElbow.x + s * 0.02, y: lElbow.y + s * 0.08 - armReach * 0.8 };
  const rWrist = { x: rElbow.x - s * 0.02, y: rElbow.y + s * 0.08 - armReach * 0.8 };
  const kneeAngle = lerp(172, scen === "warning" ? 112 : 88, effectiveDepth);
  const hipAngle = lerp(174, scen === "warning" ? 108 : 86, effectiveDepth);

  return {
    pts: { head, lShoulder, rShoulder, lElbow, rElbow, lWrist, rWrist, lHip, rHip, lKnee, rKnee, lAnkle, rAnkle },
    segments: stdSegments,
    pills: [
      { anchor: "rKnee", dx: 48, dy: -4, text: `Knee ${Math.round(kneeAngle)}°` },
      { anchor: "lHip", dx: -48, dy: -8, text: `Hip ${Math.round(hipAngle)}°` },
    ],
    tel: {
      primaryLabel: "Knee",
      primaryAngle: kneeAngle,
      secondaryLabel: "Hip",
      secondaryAngle: hipAngle,
      metricLabel: "Valgus Idx",
      metricValue: scen === "error" ? "0.28" : scen === "warning" ? "0.14" : "0.04",
      formScore,
      phase: depth > 0.86 ? "Peak Depth" : goingDown ? "Descent" : goingUp ? "Ascent" : repCount > 0 ? "Finish" : "Setup",
      status,
      repCount,
      holdSeconds: 0,
    },
  };
}
