/**
 * Dedicated Live 33-Landmark Biomechanical Evaluators for all 6 FitSphere AI exercises.
 * Replaces the old Squat-only hardcoded calculation in LiveHudStudioPage.
 */

import type { ExerciseId } from "./appState";
import {
  EXERCISE_PRESETS,
  FivePhaseRepFsm,
  LANDMARK,
  computeBilateralAsymmetryPct,
  computeJointAngleDeg,
  computeKneeValgusIndex,
  type FsmPhase,
  type JointStatus,
  type Landmark3D,
} from "./biomechanics";

export interface LiveEvaluationResult {
  primaryLabel: string;
  primaryAngle: number;
  secondaryLabel: string;
  secondaryAngle: number;
  metricLabel: string;
  metricValue: string;
  phase: string;
  status: JointStatus;
  formScore: number;
  completedReps: number;
  rejectedReps: number;
  holdSeconds: number;
  pillAnchors: Array<{ pt: Landmark3D; label: string }>;
  errorLabel: string | null;
  event?: { type: "REP_COMPLETED"; totalReps: number } | { type: "FORM_ERROR"; reason: string };
}

function mapPhaseLabel(exercise: ExerciseId, raw: FsmPhase): string {
  if (exercise === "squats") {
    return raw === "DESCENDING" ? "Descent" : raw === "BOTTOM" ? "Peak Depth" : raw === "ASCENDING" ? "Ascent" : raw === "TOP" ? "Finish" : "Setup";
  }
  if (exercise === "pushups") {
    return raw === "DESCENDING" ? "Descent" : raw === "BOTTOM" ? "Chest Low" : raw === "ASCENDING" ? "Push" : raw === "TOP" ? "Finish" : "Plank";
  }
  if (exercise === "pullups") {
    return raw === "DESCENDING" ? "Pull" : raw === "BOTTOM" ? "Chin Over Bar" : raw === "ASCENDING" ? "Lowering" : raw === "TOP" ? "Hang" : "Dead Hang";
  }
  if (exercise === "crunches") {
    return raw === "DESCENDING" ? "Contraction" : raw === "BOTTOM" ? "Peak Hold" : raw === "ASCENDING" ? "Return" : raw === "TOP" ? "Rest" : "Supine";
  }
  if (exercise === "jumpingJacks") {
    return raw === "DESCENDING" ? "Abduction" : raw === "BOTTOM" ? "Overhead" : raw === "ASCENDING" ? "Return" : "Closed";
  }
  return "Hold Active";
}

function avgPoint(a: Landmark3D, b: Landmark3D): Landmark3D {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
    visibility: Math.min(a.visibility ?? 1, b.visibility ?? 1),
  };
}

/**
 * Signed hip angle (0..360) for Plank alignment detection:
 * - < 165° => Piking Hips (hips lifted above shoulder-ankle line)
 * - 165°..195° => Neutral straight line (Optimal)
 * - > 195° => Sagging Core (hips sagging below shoulder-ankle line)
 */
function computePlankAlignmentDeg(shoulder: Landmark3D, hip: Landmark3D, ankle: Landmark3D): number {
  const acute = computeJointAngleDeg(shoulder, hip, ankle);
  const t =
    Math.abs(ankle.x - shoulder.x) > 1e-4
      ? (hip.x - shoulder.x) / (ankle.x - shoulder.x)
      : 0.5;
  const expectedLineY = shoulder.y + (ankle.y - shoulder.y) * t;
  const deviation = 180 - acute;
  // In screen coordinates, smaller Y means HIGHER (piking), larger Y means LOWER (sagging)
  return hip.y < expectedLineY ? 180 - deviation : 180 + deviation;
}

export class SixExerciseLiveTracker {
  private exercise: ExerciseId;
  private fsm: FivePhaseRepFsm;
  private prevTsMs: number | null = null;
  private prevHipX: number | null = null;
  private holdAccSec = 0;
  private lastErrorReported: string | null = null;

  // Crunch calibration
  private crunchBaselineDeg: number | null = null;
  private crunchHeadShoulderBaseDist: number | null = null;

  // Pull-up bottom extension check
  private pullupMinBottomExtension = 180;
  private pullupCompleted = 0;
  private pullupRejected = 0;

  // Jumping jack stance check
  private jackSawWideStance = false;

  constructor(exercise: ExerciseId = "squats") {
    this.exercise = exercise;
    this.fsm = new FivePhaseRepFsm(EXERCISE_PRESETS[exercise] ?? EXERCISE_PRESETS.squats);
  }

  setExercise(exercise: ExerciseId): void {
    this.exercise = exercise;
    this.reset();
  }

  reset(): void {
    this.fsm = new FivePhaseRepFsm(EXERCISE_PRESETS[this.exercise] ?? EXERCISE_PRESETS.squats);
    this.prevTsMs = null;
    this.prevHipX = null;
    this.holdAccSec = 0;
    this.lastErrorReported = null;
    this.crunchBaselineDeg = null;
    this.crunchHeadShoulderBaseDist = null;
    this.pullupMinBottomExtension = 180;
    this.pullupCompleted = 0;
    this.pullupRejected = 0;
    this.jackSawWideStance = false;
  }

  process(lm: Landmark3D[], timestampMs: number): LiveEvaluationResult {
    const dtSec = this.prevTsMs !== null ? Math.max(0.001, Math.min(0.2, (timestampMs - this.prevTsMs) / 1000)) : 0.033;
    this.prevTsMs = timestampMs;

    switch (this.exercise) {
      case "pushups":
        return this.evalPushups(lm, timestampMs);
      case "pullups":
        return this.evalPullups(lm, timestampMs, dtSec);
      case "planks":
        return this.evalPlanks(lm, dtSec);
      case "crunches":
        return this.evalCrunches(lm, timestampMs);
      case "jumpingJacks":
        return this.evalJumpingJacks(lm, timestampMs);
      case "squats":
      default:
        return this.evalSquats(lm, timestampMs);
    }
  }

  /** 1. SQUATS: Hip (23/24), Knee (25/26), Ankle (27/28) */
  private evalSquats(lm: Landmark3D[], ts: number): LiveEvaluationResult {
    const lKnee = computeJointAngleDeg(lm[LANDMARK.LEFT_HIP], lm[LANDMARK.LEFT_KNEE], lm[LANDMARK.LEFT_ANKLE]);
    const rKnee = computeJointAngleDeg(lm[LANDMARK.RIGHT_HIP], lm[LANDMARK.RIGHT_KNEE], lm[LANDMARK.RIGHT_ANKLE]);
    const lHip = computeJointAngleDeg(lm[LANDMARK.LEFT_SHOULDER], lm[LANDMARK.LEFT_HIP], lm[LANDMARK.LEFT_KNEE]);
    const rHip = computeJointAngleDeg(lm[LANDMARK.RIGHT_SHOULDER], lm[LANDMARK.RIGHT_HIP], lm[LANDMARK.RIGHT_KNEE]);
    const avgKnee = (lKnee + rKnee) / 2;
    const avgHip = (lHip + rHip) / 2;
    const valgus = Math.max(
      computeKneeValgusIndex(lm[LANDMARK.LEFT_HIP], lm[LANDMARK.LEFT_KNEE], lm[LANDMARK.LEFT_ANKLE]),
      computeKneeValgusIndex(lm[LANDMARK.RIGHT_HIP], lm[LANDMARK.RIGHT_KNEE], lm[LANDMARK.RIGHT_ANKLE])
    );
    const asym = computeBilateralAsymmetryPct(lKnee, rKnee);

    let errorLabel: string | null = null;
    let status: JointStatus = "OPTIMAL";
    if (valgus > 0.18) {
      status = "MAJOR_ERROR";
      errorLabel = "Knee Valgus";
    } else if (asym > 10 || valgus > 0.13) {
      status = "MINOR_DEVIATION";
      errorLabel = asym > 10 ? "L/R Asymmetry" : "Mild Knee Drift";
    }

    const res = this.fsm.process(avgKnee, ts);
    let event: LiveEvaluationResult["event"];
    if (res.event?.type === "REP_COMPLETED") {
      event = { type: "REP_COMPLETED", totalReps: res.completedReps };
    } else if (res.event?.type === "INCOMPLETE_DEPTH") {
      errorLabel = "Incomplete Depth";
      status = "MINOR_DEVIATION";
      event = { type: "FORM_ERROR", reason: `Incomplete Depth (${Math.round(res.event.reachedDeg)}°)` };
    } else if (status === "MAJOR_ERROR" && errorLabel !== this.lastErrorReported) {
      event = { type: "FORM_ERROR", reason: errorLabel! };
    }
    this.lastErrorReported = errorLabel;

    return {
      primaryLabel: "Knee",
      primaryAngle: avgKnee,
      secondaryLabel: "Hip",
      secondaryAngle: avgHip,
      metricLabel: "Valgus Idx",
      metricValue: valgus.toFixed(2),
      phase: mapPhaseLabel("squats", res.phase),
      status,
      formScore: status === "OPTIMAL" ? 95 : status === "MINOR_DEVIATION" ? 78 : 58,
      completedReps: res.completedReps,
      rejectedReps: res.rejectedReps,
      holdSeconds: 0,
      pillAnchors: [
        { pt: lm[LANDMARK.LEFT_KNEE], label: `Knee ${Math.round(lKnee)}°` },
        { pt: lm[LANDMARK.LEFT_HIP], label: `Hip ${Math.round(lHip)}°` },
      ],
      errorLabel,
      event,
    };
  }

  /** 2. PUSH-UPS: Shoulder (11/12), Elbow (13/14), Wrist (15/16), Hip (23/24) */
  private evalPushups(lm: Landmark3D[], ts: number): LiveEvaluationResult {
    const lElbow = computeJointAngleDeg(lm[LANDMARK.LEFT_SHOULDER], lm[LANDMARK.LEFT_ELBOW], lm[LANDMARK.LEFT_WRIST]);
    const rElbow = computeJointAngleDeg(lm[LANDMARK.RIGHT_SHOULDER], lm[LANDMARK.RIGHT_ELBOW], lm[LANDMARK.RIGHT_WRIST]);
    const avgElbow = (lElbow + rElbow) / 2;

    const lFlare = computeJointAngleDeg(lm[LANDMARK.LEFT_HIP], lm[LANDMARK.LEFT_SHOULDER], lm[LANDMARK.LEFT_ELBOW]);
    const rFlare = computeJointAngleDeg(lm[LANDMARK.RIGHT_HIP], lm[LANDMARK.RIGHT_SHOULDER], lm[LANDMARK.RIGHT_ELBOW]);
    const maxFlare = Math.max(lFlare, rFlare);

    const shoulder = avgPoint(lm[LANDMARK.LEFT_SHOULDER], lm[LANDMARK.RIGHT_SHOULDER]);
    const hip = avgPoint(lm[LANDMARK.LEFT_HIP], lm[LANDMARK.RIGHT_HIP]);
    const ankle = avgPoint(lm[LANDMARK.LEFT_ANKLE], lm[LANDMARK.RIGHT_ANKLE]);
    const hipLine = computeJointAngleDeg(shoulder, hip, ankle);
    const hipDev = Math.abs(180 - hipLine);

    let status: JointStatus = "OPTIMAL";
    let errorLabel: string | null = null;
    if (hipDev > 15) {
      status = "MAJOR_ERROR";
      errorLabel = "Hip Sag";
    } else if (maxFlare > 75) {
      status = "MINOR_DEVIATION";
      errorLabel = "Elbow Flare";
    }

    const res = this.fsm.process(avgElbow, ts);
    let event: LiveEvaluationResult["event"];
    if (res.event?.type === "REP_COMPLETED") {
      event = { type: "REP_COMPLETED", totalReps: res.completedReps };
    } else if (res.event?.type === "INCOMPLETE_DEPTH") {
      errorLabel = "Shallow Depth";
      status = "MINOR_DEVIATION";
      event = { type: "FORM_ERROR", reason: `Shallow Push-up (${Math.round(res.event.reachedDeg)}°)` };
    } else if (status === "MAJOR_ERROR" && errorLabel !== this.lastErrorReported) {
      event = { type: "FORM_ERROR", reason: errorLabel! };
    }
    this.lastErrorReported = errorLabel;

    return {
      primaryLabel: "Elbow",
      primaryAngle: avgElbow,
      secondaryLabel: "Hip Line",
      secondaryAngle: hipLine,
      metricLabel: "Elbow Flare",
      metricValue: `${Math.round(maxFlare)}°`,
      phase: mapPhaseLabel("pushups", res.phase),
      status,
      formScore: status === "OPTIMAL" ? 94 : status === "MINOR_DEVIATION" ? 76 : 56,
      completedReps: res.completedReps,
      rejectedReps: res.rejectedReps,
      holdSeconds: 0,
      pillAnchors: [
        { pt: lm[LANDMARK.LEFT_ELBOW], label: `Elbow ${Math.round(avgElbow)}°` },
        { pt: hip, label: `Hip ${Math.round(hipLine)}°` },
      ],
      errorLabel,
      event,
    };
  }

  /** 3. PULL-UPS: Wrist (15/16), Elbow (13/14), Shoulder (11/12), Hip (23/24) */
  private evalPullups(lm: Landmark3D[], ts: number, dtSec: number): LiveEvaluationResult {
    const lElbow = computeJointAngleDeg(lm[LANDMARK.LEFT_SHOULDER], lm[LANDMARK.LEFT_ELBOW], lm[LANDMARK.LEFT_WRIST]);
    const rElbow = computeJointAngleDeg(lm[LANDMARK.RIGHT_SHOULDER], lm[LANDMARK.RIGHT_ELBOW], lm[LANDMARK.RIGHT_WRIST]);
    const avgElbow = (lElbow + rElbow) / 2;

    const wristY = (lm[LANDMARK.LEFT_WRIST].y + lm[LANDMARK.RIGHT_WRIST].y) / 2;
    const shoulderY = (lm[LANDMARK.LEFT_SHOULDER].y + lm[LANDMARK.RIGHT_SHOULDER].y) / 2;
    const hipX = (lm[LANDMARK.LEFT_HIP].x + lm[LANDMARK.RIGHT_HIP].x) / 2;

    const hipSwingVel = this.prevHipX !== null ? Math.abs(hipX - this.prevHipX) / dtSec : 0;
    this.prevHipX = hipX;

    // Chin/Head relative to wrist bar line
    const chinClearPx = Math.round((shoulderY - wristY) * 100);
    const isKipping = hipSwingVel > 0.65;

    let status: JointStatus = "OPTIMAL";
    let errorLabel: string | null = null;
    if (isKipping) {
      status = "MAJOR_ERROR";
      errorLabel = "Kipping";
    }

    const res = this.fsm.process(avgElbow, ts);
    if (res.phase === "IDLE" || res.phase === "TOP") {
      this.pullupMinBottomExtension = Math.max(this.pullupMinBottomExtension, avgElbow);
    }

    let event: LiveEvaluationResult["event"];
    if (res.event?.type === "REP_COMPLETED") {
      if (this.pullupMinBottomExtension < 160) {
        this.pullupRejected += 1;
        status = "MINOR_DEVIATION";
        errorLabel = "Half Rep";
        event = { type: "FORM_ERROR", reason: `Half Rep (hang ${Math.round(this.pullupMinBottomExtension)}°)` };
      } else {
        this.pullupCompleted += 1;
        event = { type: "REP_COMPLETED", totalReps: this.pullupCompleted };
      }
      this.pullupMinBottomExtension = avgElbow;
    } else if (res.event?.type === "INCOMPLETE_DEPTH") {
      this.pullupRejected += 1;
      errorLabel = "Incomplete Pull";
      status = "MINOR_DEVIATION";
      event = { type: "FORM_ERROR", reason: "Chin below bar" };
    } else if (isKipping && errorLabel !== this.lastErrorReported) {
      event = { type: "FORM_ERROR", reason: "Kipping" };
    }
    this.lastErrorReported = errorLabel;

    return {
      primaryLabel: "Elbow",
      primaryAngle: avgElbow,
      secondaryLabel: "Bar Δ",
      secondaryAngle: Math.max(0, chinClearPx),
      metricLabel: "Kip Vel",
      metricValue: `${hipSwingVel.toFixed(2)}`,
      phase: mapPhaseLabel("pullups", res.phase),
      status,
      formScore: status === "OPTIMAL" ? 95 : status === "MINOR_DEVIATION" ? 76 : 55,
      completedReps: this.pullupCompleted,
      rejectedReps: this.pullupRejected,
      holdSeconds: 0,
      pillAnchors: [
        { pt: lm[LANDMARK.LEFT_ELBOW], label: `Elbow ${Math.round(avgElbow)}°` },
        { pt: avgPoint(lm[LANDMARK.LEFT_HIP], lm[LANDMARK.RIGHT_HIP]), label: isKipping ? "Kip!" : "Strict" },
      ],
      errorLabel,
      event,
    };
  }

  /** 4. PLANKS: Static Isometric Hold Timer — Shoulder (11/12), Hip (23/24), Ankle (27/28) */
  private evalPlanks(lm: Landmark3D[], dtSec: number): LiveEvaluationResult {
    const shoulder = avgPoint(lm[LANDMARK.LEFT_SHOULDER], lm[LANDMARK.RIGHT_SHOULDER]);
    const hip = avgPoint(lm[LANDMARK.LEFT_HIP], lm[LANDMARK.RIGHT_HIP]);
    const ankle = avgPoint(lm[LANDMARK.LEFT_ANKLE], lm[LANDMARK.RIGHT_ANKLE]);
    const elbow = avgPoint(lm[LANDMARK.LEFT_ELBOW], lm[LANDMARK.RIGHT_ELBOW]);
    const hipLine = computePlankAlignmentDeg(shoulder, hip, ankle);
    const shoulderAngle = computeJointAngleDeg(hip, shoulder, elbow);

    let status: JointStatus = "OPTIMAL";
    let phase = "Hold Active";
    let errorLabel: string | null = null;
    if (hipLine < 165) {
      status = "MINOR_DEVIATION";
      phase = "Piking Hips";
      errorLabel = "Piking Hips";
    } else if (hipLine > 195) {
      status = "MAJOR_ERROR";
      phase = "Sagging Core";
      errorLabel = "Sagging Core";
    } else {
      this.holdAccSec += dtSec;
    }

    let event: LiveEvaluationResult["event"];
    if (errorLabel && errorLabel !== this.lastErrorReported) {
      event = { type: "FORM_ERROR", reason: `${errorLabel} (${Math.round(hipLine)}°)` };
    }
    this.lastErrorReported = errorLabel;

    const holdSec = Math.floor(this.holdAccSec);
    return {
      primaryLabel: "Hip Line",
      primaryAngle: hipLine,
      secondaryLabel: "Shoulder",
      secondaryAngle: shoulderAngle,
      metricLabel: "Hold Timer",
      metricValue: `${holdSec}s`,
      phase,
      status,
      formScore: status === "OPTIMAL" ? 96 : status === "MINOR_DEVIATION" ? 74 : 52,
      completedReps: 0,
      rejectedReps: errorLabel ? 1 : 0,
      holdSeconds: holdSec,
      pillAnchors: [
        { pt: hip, label: `Hip ${Math.round(hipLine)}°` },
        { pt: shoulder, label: `${holdSec}s` },
      ],
      errorLabel,
      event,
    };
  }

  /** 5. CRUNCHES: Shoulder (11/12), Hip (23/24), Knee (25/26) — trunk angle delta >= 25° */
  private evalCrunches(lm: Landmark3D[], ts: number): LiveEvaluationResult {
    const shoulder = avgPoint(lm[LANDMARK.LEFT_SHOULDER], lm[LANDMARK.RIGHT_SHOULDER]);
    const hip = avgPoint(lm[LANDMARK.LEFT_HIP], lm[LANDMARK.RIGHT_HIP]);
    const knee = avgPoint(lm[LANDMARK.LEFT_KNEE], lm[LANDMARK.RIGHT_KNEE]);
    const nose = lm[LANDMARK.NOSE];

    const trunkAngle = computeJointAngleDeg(shoulder, hip, knee);
    if (this.crunchBaselineDeg === null || trunkAngle > this.crunchBaselineDeg) {
      this.crunchBaselineDeg = trunkAngle;
    }
    const trunkDelta = Math.max(0, this.crunchBaselineDeg - trunkAngle);

    const headDist = Math.hypot(nose.x - shoulder.x, nose.y - shoulder.y);
    if (this.crunchHeadShoulderBaseDist === null) {
      this.crunchHeadShoulderBaseDist = headDist;
    }
    const neckDrift = Math.abs(headDist - this.crunchHeadShoulderBaseDist) * 100;
    const isNeckPulling = neckDrift > 9;

    let status: JointStatus = "OPTIMAL";
    let errorLabel: string | null = null;
    if (isNeckPulling) {
      status = "MAJOR_ERROR";
      errorLabel = "Neck Pulling";
    }

    // Feed normalized angle into FSM: target is baseline - 25°
    const pseudoFsmAngle = 145 - trunkDelta;
    const res = this.fsm.process(pseudoFsmAngle, ts);
    let event: LiveEvaluationResult["event"];
    if (res.event?.type === "REP_COMPLETED") {
      event = { type: "REP_COMPLETED", totalReps: res.completedReps };
    } else if (res.event?.type === "INCOMPLETE_DEPTH") {
      status = "MINOR_DEVIATION";
      errorLabel = "Partial Range";
      event = { type: "FORM_ERROR", reason: `Short Crunch (${Math.round(trunkDelta)}° delta)` };
    } else if (isNeckPulling && errorLabel !== this.lastErrorReported) {
      event = { type: "FORM_ERROR", reason: "Neck Pulling" };
    }
    this.lastErrorReported = errorLabel;

    return {
      primaryLabel: "Trunk Δ",
      primaryAngle: trunkDelta,
      secondaryLabel: "Neck Drift",
      secondaryAngle: neckDrift,
      metricLabel: "Neck Load",
      metricValue: isNeckPulling ? "High" : "Low",
      phase: mapPhaseLabel("crunches", res.phase),
      status,
      formScore: status === "OPTIMAL" ? 95 : status === "MINOR_DEVIATION" ? 77 : 56,
      completedReps: res.completedReps,
      rejectedReps: res.rejectedReps,
      holdSeconds: 0,
      pillAnchors: [
        { pt: shoulder, label: `Δ ${Math.round(trunkDelta)}°` },
        { pt: knee, label: `Trunk ${Math.round(trunkAngle)}°` },
      ],
      errorLabel,
      event,
    };
  }

  /** 6. JUMPING JACKS: Shoulder (11/12), Ankle (27/28), Wrist (15/16) */
  private evalJumpingJacks(lm: Landmark3D[], ts: number): LiveEvaluationResult {
    const lArmAbd = computeJointAngleDeg(lm[LANDMARK.LEFT_HIP], lm[LANDMARK.LEFT_SHOULDER], lm[LANDMARK.LEFT_WRIST]);
    const rArmAbd = computeJointAngleDeg(lm[LANDMARK.RIGHT_HIP], lm[LANDMARK.RIGHT_SHOULDER], lm[LANDMARK.RIGHT_WRIST]);
    const avgArmAbd = (lArmAbd + rArmAbd) / 2;
    const armAsym = computeBilateralAsymmetryPct(lArmAbd, rArmAbd);

    const hipWidth = Math.max(0.05, Math.abs(lm[LANDMARK.LEFT_HIP].x - lm[LANDMARK.RIGHT_HIP].x));
    const ankleWidth = Math.abs(lm[LANDMARK.LEFT_ANKLE].x - lm[LANDMARK.RIGHT_ANKLE].x);
    const stanceRatio = ankleWidth / hipWidth;
    if (stanceRatio >= 1.35) this.jackSawWideStance = true;

    let status: JointStatus = "OPTIMAL";
    let errorLabel: string | null = null;
    if (armAsym > 14 && avgArmAbd > 80) {
      status = "MAJOR_ERROR";
      errorLabel = "Asymmetric Arm Reach";
    } else if (avgArmAbd > 130 && stanceRatio < 1.35) {
      status = "MINOR_DEVIATION";
      errorLabel = "Partial Foot Abduction";
    }

    const res = this.fsm.process(avgArmAbd, ts);
    let event: LiveEvaluationResult["event"];
    if (res.event?.type === "REP_COMPLETED") {
      if (!this.jackSawWideStance) {
        status = "MINOR_DEVIATION";
        errorLabel = "Partial Foot Abduction";
        event = { type: "FORM_ERROR", reason: "Jump feet wider" };
      } else {
        event = { type: "REP_COMPLETED", totalReps: res.completedReps };
      }
      this.jackSawWideStance = false;
    } else if (status === "MAJOR_ERROR" && errorLabel !== this.lastErrorReported) {
      event = { type: "FORM_ERROR", reason: errorLabel! };
    }
    this.lastErrorReported = errorLabel;

    return {
      primaryLabel: "Arm Reach",
      primaryAngle: avgArmAbd,
      secondaryLabel: "Stance",
      secondaryAngle: stanceRatio * 100,
      metricLabel: "Symmetry",
      metricValue: `${armAsym.toFixed(1)}%`,
      phase: mapPhaseLabel("jumpingJacks", res.phase),
      status,
      formScore: status === "OPTIMAL" ? 95 : status === "MINOR_DEVIATION" ? 78 : 58,
      completedReps: res.completedReps,
      rejectedReps: res.rejectedReps,
      holdSeconds: 0,
      pillAnchors: [
        { pt: lm[LANDMARK.RIGHT_SHOULDER], label: `Arm ${Math.round(avgArmAbd)}°` },
        { pt: lm[LANDMARK.LEFT_ANKLE], label: `${stanceRatio.toFixed(1)}×` },
      ],
      errorLabel,
      event,
    };
  }
}
