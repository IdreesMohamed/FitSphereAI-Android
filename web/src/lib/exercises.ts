import type { ExerciseId } from "./appState";

export interface ExerciseSpec {
  id: ExerciseId;
  name: string;
  shortName: string;
  category: string;
  pastelGroup: "Push & Arms" | "Squats & Legs" | "Core" | "Mobility & Hips" | "Cardio & HIIT";
  pastelHex: string;
  pastelTextHex: string;
  difficulty: "Beginner" | "Intermediate" | "Advanced";
  isStaticHold?: boolean;
  defaultTargetReps: number; // seconds if isStaticHold
  targetJoints: string[];
  landmarks: string;
  fsmPhases: readonly string[];
  peakRule: string;
  formErrors: Array<{ name: string; rule: string }>;
  coachingCue: string;
  shortCue: string; // 2-4 words for "Coach In Your Ear"
  summary: string;
}

/** FormCoach-inspired Soft Pastel Exercise Category Palette */
export const PASTEL_CATEGORIES = {
  pushArms: { label: "Push & Arms", bg: "#FFE4E1", text: "#9F1239" },
  squatsLegs: { label: "Squats & Legs", bg: "#FEF3C7", text: "#92400E" },
  core: { label: "Core", bg: "#E0F2FE", text: "#0369A1" },
  mobilityHips: { label: "Mobility & Hips", bg: "#D1FAE5", text: "#065F46" },
  cardioHiit: { label: "Cardio & HIIT", bg: "#FCE7F3", text: "#9D174D" },
} as const;

export const EXERCISE_SPECS: Record<ExerciseId, ExerciseSpec> = {
  squats: {
    id: "squats",
    name: "Squats",
    shortName: "Squats",
    category: "Lower Body Kinematics",
    pastelGroup: "Squats & Legs",
    pastelHex: PASTEL_CATEGORIES.squatsLegs.bg,
    pastelTextHex: PASTEL_CATEGORIES.squatsLegs.text,
    difficulty: "Beginner",
    defaultTargetReps: 15,
    targetJoints: ["Hip", "Knee", "Ankle"],
    landmarks: "Hip (23/24), Knee (25/26), Ankle (27/28)",
    fsmPhases: ["Setup", "Descent", "Peak Depth", "Ascent", "Finish"],
    peakRule: "Knee Angle <= 90° ± 12°",
    formErrors: [
      { name: "Incomplete Depth", rule: "Angle > 105° at reversal" },
      { name: "Knee Valgus", rule: "Knee keypoint collapses inward past ankle X" },
    ],
    coachingCue: "Keep your chest tall and drive knees outward over your toes.",
    shortCue: "Sink deeper",
    summary: "Bilateral lower-body flexion tracking hip depth, knee tracking, and ankle mobility.",
  },
  pushups: {
    id: "pushups",
    name: "Push-ups",
    shortName: "Push-ups",
    category: "Upper Body Horizontal Push",
    pastelGroup: "Push & Arms",
    pastelHex: PASTEL_CATEGORIES.pushArms.bg,
    pastelTextHex: PASTEL_CATEGORIES.pushArms.text,
    difficulty: "Beginner",
    defaultTargetReps: 12,
    targetJoints: ["Shoulder", "Elbow", "Wrist", "Hip"],
    landmarks: "Shoulder (11/12), Elbow (13/14), Wrist (15/16), Hip (23/24)",
    fsmPhases: ["Plank", "Descent", "Chest Low", "Push", "Finish"],
    peakRule: "Elbow Angle <= 90°",
    formErrors: [
      { name: "Elbow Flare", rule: "Elbow-torso angle > 75°" },
      { name: "Hip Sag", rule: "Shoulder-hip-ankle deviation > 15°" },
    ],
    coachingCue: "Tuck elbows to 45 degrees and lock a neutral spinal line.",
    shortCue: "Chest up",
    summary: "Monitors elbow flare angle, chest depth, and lumbopelvic alignment throughout the press.",
  },
  pullups: {
    id: "pullups",
    name: "Pull-ups",
    shortName: "Pull-ups",
    category: "Upper Body Vertical Pull",
    pastelGroup: "Push & Arms",
    pastelHex: PASTEL_CATEGORIES.pushArms.bg,
    pastelTextHex: PASTEL_CATEGORIES.pushArms.text,
    difficulty: "Advanced",
    defaultTargetReps: 8,
    targetJoints: ["Wrist", "Elbow", "Shoulder", "Hip"],
    landmarks: "Wrist (15/16), Elbow (13/14), Shoulder (11/12), Hip (23/24)",
    fsmPhases: ["Dead Hang", "Pull", "Chin Over Bar", "Lowering", "Hang"],
    peakRule: "Wrist Y < Shoulder Y",
    formErrors: [
      { name: "Kipping", rule: "Excessive hip/knee swing velocity" },
      { name: "Half Rep", rule: "Elbow extension < 160° at bottom" },
    ],
    coachingCue: "Initiate with scapular depression and control the full dead hang.",
    shortCue: "Full hang",
    summary: "Strict vertical pulling validation ensuring full extension and zero momentum kipping.",
  },
  planks: {
    id: "planks",
    name: "Planks",
    shortName: "Planks",
    category: "Static Core Isometric Hold",
    pastelGroup: "Core",
    pastelHex: PASTEL_CATEGORIES.core.bg,
    pastelTextHex: PASTEL_CATEGORIES.core.text,
    difficulty: "Beginner",
    isStaticHold: true,
    defaultTargetReps: 60,
    targetJoints: ["Shoulder", "Hip", "Ankle"],
    landmarks: "Shoulder (11/12), Hip (23/24), Ankle (27/28)",
    fsmPhases: ["Setup", "Hold Active", "Aligned", "Peak Hold", "Complete"],
    peakRule: "Hip Alignment 165° – 195°",
    formErrors: [
      { name: "Piking Hips", rule: "Hip angle < 165° elevated" },
      { name: "Sagging Core", rule: "Hip angle > 195° depressed" },
    ],
    coachingCue: "Brace ribs down and squeeze glutes to maintain a calm straight line.",
    shortCue: "Brace core",
    summary: "Continuous isometric alignment timer pausing automatically when hips pike or sag.",
  },
  crunches: {
    id: "crunches",
    name: "Crunches",
    shortName: "Crunches",
    category: "Abdominal Flexion",
    pastelGroup: "Core",
    pastelHex: PASTEL_CATEGORIES.core.bg,
    pastelTextHex: PASTEL_CATEGORIES.core.text,
    difficulty: "Beginner",
    defaultTargetReps: 20,
    targetJoints: ["Shoulder", "Hip", "Knee"],
    landmarks: "Shoulder (11/12), Hip (23/24), Knee (25/26)",
    fsmPhases: ["Supine", "Contraction", "Peak Hold", "Return", "Rest"],
    peakRule: "Trunk angle delta >= 25°",
    formErrors: [
      { name: "Neck Pulling", rule: "Cervical landmark drift relative to shoulders" },
      { name: "Short Motion", rule: "Trunk flexion delta < 25°" },
    ],
    coachingCue: "Curl your ribcage toward your pelvis with a relaxed neutral neck.",
    shortCue: "Relax neck",
    summary: "Validates true thoracic abdominal flexion while filtering cervical neck compensation.",
  },
  jumpingJacks: {
    id: "jumpingJacks",
    name: "Jumping Jacks",
    shortName: "Jacks",
    category: "Cardio & Coordination",
    pastelGroup: "Cardio & HIIT",
    pastelHex: PASTEL_CATEGORIES.cardioHiit.bg,
    pastelTextHex: PASTEL_CATEGORIES.cardioHiit.text,
    difficulty: "Beginner",
    defaultTargetReps: 30,
    targetJoints: ["Shoulder", "Ankle", "Wrist"],
    landmarks: "Shoulder (11/12), Ankle (27/28), Wrist (15/16)",
    fsmPhases: ["Closed", "Abduction", "Overhead", "Return", "Closed"],
    peakRule: "Wrists overhead & wide stance",
    formErrors: [
      { name: "Asymmetric Arm Reach", rule: "Left/right wrist elevation delta > 14%" },
      { name: "Partial Foot Abduction", rule: "Stance width < 1.35× hip width" },
    ],
    coachingCue: "Reach both wrists cleanly overhead in rhythm with soft landings.",
    shortCue: "Two more",
    summary: "High-tempo bilateral coordination tracker checking symmetric arm reach and stance width.",
  },
};

export const EXERCISE_LIST: ExerciseSpec[] = [
  EXERCISE_SPECS.squats,
  EXERCISE_SPECS.pushups,
  EXERCISE_SPECS.pullups,
  EXERCISE_SPECS.planks,
  EXERCISE_SPECS.crunches,
  EXERCISE_SPECS.jumpingJacks,
];
