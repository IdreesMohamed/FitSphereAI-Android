/**
 * FitSphere AI — Web / TypeScript Biomechanical Vector Geometry Engine
 * Mirrors the Kotlin and Python engines identically for deterministic parity.
 */

export interface Landmark3D {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export type JointStatus = "OPTIMAL" | "MINOR_DEVIATION" | "MAJOR_ERROR";
export type FsmPhase = "IDLE" | "DESCENDING" | "BOTTOM" | "ASCENDING" | "TOP";
export type FsmMode = "FLEXION_FIRST" | "EXTENSION_FIRST";

export interface ExerciseFsmConfig {
  slug: string;
  name: string;
  mode: FsmMode;
  primaryJoint: "KNEE" | "HIP" | "ELBOW";
  baselineAngleDeg: number;
  descentThresholdDeg: number;
  targetDepthDeg: number;
  toleranceDeg: number;
  warningToleranceDeg: number;
  hysteresisCooldownMs: number;
  maxValgusIndex: number;
  maxAsymmetryPct: number;
}

export const LANDMARK = {
  NOSE: 0,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const;

export const SKELETON_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [LANDMARK.LEFT_SHOULDER, LANDMARK.RIGHT_SHOULDER],
  [LANDMARK.LEFT_HIP, LANDMARK.RIGHT_HIP],
  [LANDMARK.LEFT_SHOULDER, LANDMARK.LEFT_HIP],
  [LANDMARK.RIGHT_SHOULDER, LANDMARK.RIGHT_HIP],
  [LANDMARK.LEFT_SHOULDER, LANDMARK.LEFT_ELBOW],
  [LANDMARK.LEFT_ELBOW, LANDMARK.LEFT_WRIST],
  [LANDMARK.RIGHT_SHOULDER, LANDMARK.RIGHT_ELBOW],
  [LANDMARK.RIGHT_ELBOW, LANDMARK.RIGHT_WRIST],
  [LANDMARK.LEFT_HIP, LANDMARK.LEFT_KNEE],
  [LANDMARK.LEFT_KNEE, LANDMARK.LEFT_ANKLE],
  [LANDMARK.RIGHT_HIP, LANDMARK.RIGHT_KNEE],
  [LANDMARK.RIGHT_KNEE, LANDMARK.RIGHT_ANKLE],
];

export const EXERCISE_PRESETS: Record<string, ExerciseFsmConfig> = {
  squats: {
    slug: "bodyweight-squat",
    name: "Squats",
    mode: "FLEXION_FIRST",
    primaryJoint: "KNEE",
    baselineAngleDeg: 170,
    descentThresholdDeg: 155,
    targetDepthDeg: 90,
    toleranceDeg: 12,
    warningToleranceDeg: 20,
    hysteresisCooldownMs: 400,
    maxValgusIndex: 0.18,
    maxAsymmetryPct: 10,
  },
  squat: {
    slug: "bodyweight-squat",
    name: "Air Squat",
    mode: "FLEXION_FIRST",
    primaryJoint: "KNEE",
    baselineAngleDeg: 170,
    descentThresholdDeg: 155,
    targetDepthDeg: 90,
    toleranceDeg: 12,
    warningToleranceDeg: 20,
    hysteresisCooldownMs: 400,
    maxValgusIndex: 0.18,
    maxAsymmetryPct: 10,
  },
  pushups: {
    slug: "push-up",
    name: "Push-ups",
    mode: "FLEXION_FIRST",
    primaryJoint: "ELBOW",
    baselineAngleDeg: 168,
    descentThresholdDeg: 150,
    targetDepthDeg: 90,
    toleranceDeg: 12,
    warningToleranceDeg: 20,
    hysteresisCooldownMs: 350,
    maxValgusIndex: 0.25,
    maxAsymmetryPct: 12,
  },
  pullups: {
    slug: "pull-up",
    name: "Pull-ups",
    mode: "FLEXION_FIRST",
    primaryJoint: "ELBOW",
    baselineAngleDeg: 168,
    descentThresholdDeg: 148,
    targetDepthDeg: 75,
    toleranceDeg: 15,
    warningToleranceDeg: 22,
    hysteresisCooldownMs: 400,
    maxValgusIndex: 0.25,
    maxAsymmetryPct: 12,
  },
  planks: {
    slug: "plank-hold",
    name: "Planks",
    mode: "FLEXION_FIRST",
    primaryJoint: "HIP",
    baselineAngleDeg: 180,
    descentThresholdDeg: 165,
    targetDepthDeg: 180,
    toleranceDeg: 15,
    warningToleranceDeg: 20,
    hysteresisCooldownMs: 400,
    maxValgusIndex: 0.2,
    maxAsymmetryPct: 12,
  },
  crunches: {
    slug: "crunches",
    name: "Crunches",
    mode: "FLEXION_FIRST",
    primaryJoint: "HIP",
    baselineAngleDeg: 145,
    descentThresholdDeg: 132,
    targetDepthDeg: 112,
    toleranceDeg: 10,
    warningToleranceDeg: 16,
    hysteresisCooldownMs: 300,
    maxValgusIndex: 0.25,
    maxAsymmetryPct: 12,
  },
  jumpingJacks: {
    slug: "jumping-jacks",
    name: "Jumping Jacks",
    mode: "EXTENSION_FIRST",
    primaryJoint: "ELBOW",
    baselineAngleDeg: 22,
    descentThresholdDeg: 45,
    targetDepthDeg: 152,
    toleranceDeg: 18,
    warningToleranceDeg: 25,
    hysteresisCooldownMs: 220,
    maxValgusIndex: 0.25,
    maxAsymmetryPct: 14,
  },
};

const EPSILON = 1e-6;

/**
 * 3-Point Joint Angle Formula around vertex B:
 * theta = |(atan2(C.y - B.y, C.x - B.x) - atan2(A.y - B.y, A.x - B.x)) * (180 / PI)|
 * If theta > 180°, theta = 360° - theta.
 */
export function computeJointAngleDeg(a: Landmark3D, b: Landmark3D, c: Landmark3D): number {
  const radians = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let theta = Math.abs(radians * (180 / Math.PI));
  if (theta > 180) theta = 360 - theta;
  return theta;
}

/** Coronal-plane Knee Valgus Index: V_valgus = |x_knee - x_ankle| / ||x_hip - x_ankle|| */
export function computeKneeValgusIndex(hip: Landmark3D, knee: Landmark3D, ankle: Landmark3D): number {
  const denom = Math.abs(hip.x - ankle.x);
  if (denom < EPSILON) return Math.abs(knee.x - ankle.x);
  return Math.abs(knee.x - ankle.x) / denom;
}

/** Bilateral Asymmetry Index: A_joint = (|theta_L - theta_R| / max(theta_L, theta_R)) * 100% */
export function computeBilateralAsymmetryPct(thetaLeft: number, thetaRight: number): number {
  const denom = Math.max(Math.abs(thetaLeft), Math.abs(thetaRight));
  if (denom < EPSILON) return 0;
  return (Math.abs(thetaLeft - thetaRight) / denom) * 100;
}

/** EMA keypoint stabilizer with confidence threshold tau = 0.15 */
export class LandmarkSmoother {
  private prev: Landmark3D[] | null = null;
  constructor(private readonly alpha = 0.35, private readonly tau = 0.15) {}

  smooth(raw: Landmark3D[]): Landmark3D[] {
    if (!this.prev || this.prev.length !== raw.length) {
      this.prev = raw.map((p) => ({ ...p }));
      return raw;
    }
    const next = raw.map((curr, i) => {
      const prev = this.prev![i];
      if ((curr.visibility ?? 1) < this.tau) {
        return { ...prev, visibility: curr.visibility };
      }
      return {
        x: this.alpha * curr.x + (1 - this.alpha) * prev.x,
        y: this.alpha * curr.y + (1 - this.alpha) * prev.y,
        z: this.alpha * curr.z + (1 - this.alpha) * prev.z,
        visibility: curr.visibility,
      };
    });
    this.prev = next;
    return next;
  }

  reset(): void {
    this.prev = null;
  }
}

export interface FsmStepResult {
  phase: FsmPhase;
  completedReps: number;
  rejectedReps: number;
  lastRejectionReason: string | null;
  event?: { type: "REP_COMPLETED"; totalReps: number } | { type: "INCOMPLETE_DEPTH"; reachedDeg: number };
}

/** Deterministic 5-phase form-gated FSM rep counter with 400ms hysteresis cooldown. */
export class FivePhaseRepFsm {
  private phase: FsmPhase = "IDLE";
  private completedReps = 0;
  private rejectedReps = 0;
  private prevAngle: number | null = null;
  private prevTs: number | null = null;
  private lastTopTs = -Infinity;
  private extremeAngle: number;
  private lastRejectionReason: string | null = null;

  constructor(private config: ExerciseFsmConfig) {
    this.extremeAngle = config.baselineAngleDeg;
  }

  setConfig(config: ExerciseFsmConfig): void {
    this.config = config;
    this.reset();
  }

  reset(): void {
    this.phase = "IDLE";
    this.completedReps = 0;
    this.rejectedReps = 0;
    this.prevAngle = null;
    this.prevTs = null;
    this.lastTopTs = -Infinity;
    this.extremeAngle = this.config.baselineAngleDeg;
    this.lastRejectionReason = null;
  }

  process(angleDeg: number, timestampMs: number): FsmStepResult {
    if (this.prevAngle === null || this.prevTs === null) {
      this.prevAngle = angleDeg;
      this.prevTs = timestampMs;
      this.extremeAngle = angleDeg;
      return this.state();
    }

    const dtSec = Math.max(1, timestampMs - this.prevTs) / 1000;
    const dThetaDt = (angleDeg - this.prevAngle) / dtSec;
    this.prevAngle = angleDeg;
    this.prevTs = timestampMs;

    const isFlexionFirst = this.config.mode === "FLEXION_FIRST";
    const normAngle = isFlexionFirst ? angleDeg : 180 - angleDeg;
    const normVel = isFlexionFirst ? dThetaDt : -dThetaDt;
    const normBaseline = isFlexionFirst ? this.config.baselineAngleDeg : 180 - this.config.baselineAngleDeg;
    const normDescent = isFlexionFirst ? this.config.descentThresholdDeg : 180 - this.config.descentThresholdDeg;
    const normTarget = isFlexionFirst ? this.config.targetDepthDeg : 180 - this.config.targetDepthDeg;

    const inCooldown = timestampMs - this.lastTopTs < this.config.hysteresisCooldownMs;
    const deadband = 6;
    let event: FsmStepResult["event"];

    switch (this.phase) {
      case "IDLE":
        if (!inCooldown && normAngle <= normDescent && normVel < -deadband) {
          this.phase = "DESCENDING";
          this.extremeAngle = angleDeg;
          this.lastRejectionReason = null;
        }
        break;
      case "DESCENDING":
        this.extremeAngle = isFlexionFirst
          ? Math.min(this.extremeAngle, angleDeg)
          : Math.max(this.extremeAngle, angleDeg);
        if (normAngle <= normTarget + this.config.toleranceDeg) {
          this.phase = "BOTTOM";
        } else if (normVel > deadband) {
          this.rejectedReps += 1;
          this.lastRejectionReason = "Incomplete Depth";
          event = { type: "INCOMPLETE_DEPTH", reachedDeg: this.extremeAngle };
          this.phase = "IDLE";
        }
        break;
      case "BOTTOM":
        this.extremeAngle = isFlexionFirst
          ? Math.min(this.extremeAngle, angleDeg)
          : Math.max(this.extremeAngle, angleDeg);
        if (normVel > deadband) this.phase = "ASCENDING";
        break;
      case "ASCENDING":
        if (normAngle >= normBaseline - this.config.toleranceDeg) {
          this.phase = "TOP";
          if (!inCooldown) {
            this.completedReps += 1;
            this.lastTopTs = timestampMs;
            event = { type: "REP_COMPLETED", totalReps: this.completedReps };
          }
        }
        break;
      case "TOP":
        if (!inCooldown && Math.abs(normVel) <= deadband * 2) {
          this.phase = "IDLE";
        } else if (!inCooldown && normAngle <= normDescent && normVel < -deadband) {
          this.phase = "DESCENDING";
          this.extremeAngle = angleDeg;
        }
        break;
    }

    return { ...this.state(), event };
  }

  private state(): FsmStepResult {
    return {
      phase: this.phase,
      completedReps: this.completedReps,
      rejectedReps: this.rejectedReps,
      lastRejectionReason: this.lastRejectionReason,
    };
  }
}

export type CameraViewAngle = "FRONT" | "SIDE" | "BACK";

export interface FramingAssessment {
  isAdequate: boolean;
  visibilityAvg: number;
  viewAngle: CameraViewAngle;
  toastMessage: string | null;
}

/**
 * 360° Positioning & Framing Assistant.
 * Detects inadequate framing ("Step back so your whole body is on screen")
 * and estimates Front / Side / Back camera orientation.
 */
export function evaluateFramingAndView(landmarks: Landmark3D[]): FramingAssessment {
  if (landmarks.length < 33) {
    return {
      isAdequate: false,
      visibilityAvg: 0,
      viewAngle: "FRONT",
      toastMessage: "Step back so your whole body is on screen",
    };
  }

  const keyIds = [
    LANDMARK.NOSE,
    LANDMARK.LEFT_SHOULDER,
    LANDMARK.RIGHT_SHOULDER,
    LANDMARK.LEFT_HIP,
    LANDMARK.RIGHT_HIP,
    LANDMARK.LEFT_KNEE,
    LANDMARK.RIGHT_KNEE,
    LANDMARK.LEFT_ANKLE,
    LANDMARK.RIGHT_ANKLE,
  ];
  const visAvg = keyIds.reduce<number>((sum, i) => sum + (landmarks[i].visibility ?? 1), 0) / keyIds.length;
  const outOfBounds = keyIds.some((i) => {
    const p = landmarks[i];
    return p.x < 0.03 || p.x > 0.97 || p.y < 0.02 || p.y > 0.98;
  });

  const ls = landmarks[LANDMARK.LEFT_SHOULDER];
  const rs = landmarks[LANDMARK.RIGHT_SHOULDER];
  const shoulderSpan = Math.abs(ls.x - rs.x);
  const viewAngle: CameraViewAngle =
    shoulderSpan < 0.12 ? "SIDE" : ls.x > rs.x ? "FRONT" : "BACK";

  const isAdequate = visAvg >= 0.78 && !outOfBounds;
  return {
    isAdequate,
    visibilityAvg: visAvg,
    viewAngle,
    toastMessage: isAdequate ? null : "Step back so your whole body is on screen",
  };
}

/**
 * Hands-Free Both-Hands-Raised Gesture Detector.
 * Fires when both wrists (15, 16) stay above shoulder/head level for 2.0 continuous seconds.
 */
export class BothHandsGestureDetector {
  private holdStartMs: number | null = null;
  private triggered = false;
  constructor(private readonly holdDurationMs = 2000) {}

  update(landmarks: Landmark3D[], timestampMs: number): { progress: number; fired: boolean } {
    if (landmarks.length < 33) {
      this.reset();
      return { progress: 0, fired: false };
    }

    const lw = landmarks[LANDMARK.LEFT_WRIST];
    const rw = landmarks[LANDMARK.RIGHT_WRIST];
    const ls = landmarks[LANDMARK.LEFT_SHOULDER];
    const rs = landmarks[LANDMARK.RIGHT_SHOULDER];
    const nose = landmarks[LANDMARK.NOSE];

    const handsRaised =
      lw.y < Math.min(ls.y, nose.y + 0.08) &&
      rw.y < Math.min(rs.y, nose.y + 0.08);

    if (!handsRaised) {
      this.reset();
      return { progress: 0, fired: false };
    }

    if (this.holdStartMs === null) {
      this.holdStartMs = timestampMs;
    }
    const elapsed = timestampMs - this.holdStartMs;
    const progress = Math.min(1, elapsed / this.holdDurationMs);

    if (elapsed >= this.holdDurationMs && !this.triggered) {
      this.triggered = true;
      return { progress: 1, fired: true };
    }
    return { progress, fired: false };
  }

  reset(): void {
    this.holdStartMs = null;
    this.triggered = false;
  }
}
