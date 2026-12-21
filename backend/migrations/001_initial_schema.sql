-- ============================================================================
-- FitSphere AI — Initial PostgreSQL Schema Migration (001_initial_schema.sql)
-- Privacy-First, Zero-Knowledge Telemetry & BIPA (740 ILCS 14/) Compliant DDL
-- PostgreSQL 15+
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- ENUM TYPES
-- ----------------------------------------------------------------------------
DO $$ BEGIN
    CREATE TYPE subscription_platform AS ENUM ('APPLE', 'GOOGLE', 'STRIPE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE subscription_status AS ENUM ('TRIALLING', 'ACTIVE', 'PAST_DUE', 'EXPIRED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE plan_tier AS ENUM ('FREEMIUM', 'TRAINEE_PREMIUM', 'TRAINER_PRO', 'ENTERPRISE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE fsm_phase AS ENUM ('IDLE', 'DESCENDING', 'BOTTOM', 'ASCENDING', 'TOP');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE vlm_job_status AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ----------------------------------------------------------------------------
-- UTILITY TRIGGER: updated_at auto-maintenance
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 1. USERS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    user_id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email                            VARCHAR(255) NOT NULL UNIQUE,
    password_hash                    VARCHAR(255) NOT NULL,
    readiness_score                  INT NOT NULL DEFAULT 75 CHECK (readiness_score BETWEEN 0 AND 100),
    strength_score                   INT NOT NULL DEFAULT 50 CHECK (strength_score BETWEEN 0 AND 100),
    completed_workouts_count         INT NOT NULL DEFAULT 0 CHECK (completed_workouts_count >= 0),
    last_paywall_dismissed_workout   INT CHECK (last_paywall_dismissed_workout IS NULL OR last_paywall_dismissed_workout >= 0),
    created_at                       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (LOWER(email));

CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. BIPA CONSENT RECORDS (Illinois Biometric Information Privacy Act, 740 ILCS 14/)
-- Retention schedule MUST be <= 3 years from initial interaction/consent.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bipa_consent_records (
    consent_id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                 UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    consent_given           BOOLEAN NOT NULL,
    policy_version          VARCHAR(32) NOT NULL DEFAULT '1.0.0',
    consent_scope           TEXT NOT NULL DEFAULT 'Ephemeral on-device 33-landmark pose estimation in volatile RAM only; zero raw video storage or cloud transmission.',
    purpose_statement       TEXT NOT NULL DEFAULT 'Real-time biomechanical exercise form coaching, repetition counting, and mobility scoring.',
    written_signature_ref   VARCHAR(128) NOT NULL,
    consent_timestamp       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    retention_due_date      TIMESTAMPTZ NOT NULL,
    revoked_at              TIMESTAMPTZ,
    CONSTRAINT chk_bipa_retention_max_3y
        CHECK (retention_due_date > consent_timestamp AND retention_due_date <= consent_timestamp + INTERVAL '3 years 1 day')
);

CREATE INDEX IF NOT EXISTS idx_bipa_user_active
    ON bipa_consent_records (user_id, consent_given, consent_timestamp DESC)
    WHERE revoked_at IS NULL;

-- ----------------------------------------------------------------------------
-- 3. SUBSCRIPTIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS subscriptions (
    id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                   UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    platform                  subscription_platform NOT NULL,
    status                    subscription_status NOT NULL,
    tier                      plan_tier NOT NULL DEFAULT 'FREEMIUM',
    external_customer_id      VARCHAR(255),
    external_subscription_id  VARCHAR(255) UNIQUE,
    external_price_id         VARCHAR(255),
    cancel_at_period_end      BOOLEAN NOT NULL DEFAULT FALSE,
    trial_ends_at             TIMESTAMPTZ,
    current_period_end        TIMESTAMPTZ NOT NULL,
    created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user_status
    ON subscriptions (user_id, status, current_period_end DESC);

CREATE INDEX IF NOT EXISTS idx_subscriptions_external_customer
    ON subscriptions (external_customer_id)
    WHERE external_customer_id IS NOT NULL;

CREATE TRIGGER trg_subscriptions_updated_at
    BEFORE UPDATE ON subscriptions
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. USER ENTITLEMENTS (1:1 materialized permission projection per user)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_entitlements (
    user_id                   UUID PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    can_access_pro_exercises  BOOLEAN NOT NULL DEFAULT FALSE,
    can_use_vlm_analysis      BOOLEAN NOT NULL DEFAULT FALSE,
    daily_set_limit           INT NOT NULL DEFAULT 3 CHECK (daily_set_limit >= 0),
    daily_sets_used           INT NOT NULL DEFAULT 0 CHECK (daily_sets_used >= 0),
    daily_quota_reset_at      TIMESTAMPTZ NOT NULL DEFAULT (DATE_TRUNC('day', NOW()) + INTERVAL '1 day'),
    updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_user_entitlements_updated_at
    BEFORE UPDATE ON user_entitlements
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. EXERCISES
-- fsm_config JSONB contract:
-- {
--   "mode": "FLEXION_FIRST" | "EXTENSION_FIRST",
--   "primary_joint": "KNEE" | "ELBOW" | "HIP" | "SHOULDER",
--   "camera_plane": "SAGITTAL" | "CORONAL",
--   "baseline_angle_deg": 170.0,
--   "descent_threshold_deg": 155.0,
--   "bottom_target_deg": 90.0,
--   "tolerance_deg": 12.0,
--   "warning_tolerance_deg": 20.0,
--   "hysteresis_cooldown_ms": 400,
--   "max_valgus_index": 0.18,
--   "max_asymmetry_pct": 10.0,
--   "min_visibility_confidence": 0.85
-- }
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS exercises (
    exercise_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug             VARCHAR(100) NOT NULL UNIQUE,
    name             VARCHAR(180) NOT NULL,
    category         VARCHAR(64) NOT NULL,
    primary_muscles  TEXT[] NOT NULL DEFAULT '{}',
    is_pro           BOOLEAN NOT NULL DEFAULT FALSE,
    fsm_config       JSONB NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_fsm_config_object CHECK (jsonb_typeof(fsm_config) = 'object')
);

CREATE INDEX IF NOT EXISTS idx_exercises_category ON exercises (category);
CREATE INDEX IF NOT EXISTS idx_exercises_primary_muscles ON exercises USING GIN (primary_muscles);
CREATE INDEX IF NOT EXISTS idx_exercises_fsm_config ON exercises USING GIN (fsm_config);

-- ----------------------------------------------------------------------------
-- 6. WORKOUTS & WORKOUT SETS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS workouts (
    workout_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    overall_form_score  FLOAT CHECK (overall_form_score IS NULL OR (overall_form_score BETWEEN 0.0 AND 100.0)),
    total_tonnage_kg    FLOAT NOT NULL DEFAULT 0.0 CHECK (total_tonnage_kg >= 0.0),
    scoring_version     VARCHAR(32) NOT NULL DEFAULT 'kinematic-v1.0',
    started_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at        TIMESTAMPTZ,
    notes               TEXT
);

CREATE INDEX IF NOT EXISTS idx_workouts_user_started
    ON workouts (user_id, started_at DESC);

CREATE TABLE IF NOT EXISTS workout_sets (
    set_id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workout_id          UUID NOT NULL REFERENCES workouts(workout_id) ON DELETE CASCADE,
    exercise_id         UUID NOT NULL REFERENCES exercises(exercise_id) ON DELETE RESTRICT,
    set_number          INT NOT NULL DEFAULT 1 CHECK (set_number >= 1),
    completed_reps      INT NOT NULL DEFAULT 0 CHECK (completed_reps >= 0),
    rejected_reps       INT NOT NULL DEFAULT 0 CHECK (rejected_reps >= 0),
    load_kg             FLOAT NOT NULL DEFAULT 0.0 CHECK (load_kg >= 0.0),
    set_form_score      FLOAT CHECK (set_form_score IS NULL OR (set_form_score BETWEEN 0.0 AND 100.0)),
    tut_seconds         INT NOT NULL DEFAULT 0 CHECK (tut_seconds >= 0),
    max_valgus_index    FLOAT CHECK (max_valgus_index IS NULL OR max_valgus_index >= 0.0),
    avg_asymmetry_pct   FLOAT CHECK (avg_asymmetry_pct IS NULL OR (avg_asymmetry_pct BETWEEN 0.0 AND 100.0)),
    rpe                 FLOAT CHECK (rpe IS NULL OR (rpe BETWEEN 1.0 AND 10.0)),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workout_sets_workout ON workout_sets (workout_id, set_number);
CREATE INDEX IF NOT EXISTS idx_workout_sets_exercise ON workout_sets (exercise_id);

-- ----------------------------------------------------------------------------
-- 7. EXERCISE TELEMETRY
-- Strictly normalized 33-point numeric vectors & derived angles.
-- Raw camera frames / facial images MUST NEVER be persisted here.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS exercise_telemetry (
    telemetry_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    set_id           UUID NOT NULL REFERENCES workout_sets(set_id) ON DELETE CASCADE,
    frame_number     INT NOT NULL CHECK (frame_number >= 0),
    timestamp_ms     BIGINT NOT NULL CHECK (timestamp_ms >= 0),
    landmark_coords  JSONB NOT NULL,
    computed_angles  JSONB NOT NULL,
    fsm_state        fsm_phase NOT NULL DEFAULT 'IDLE',
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_telemetry_set_frame UNIQUE (set_id, frame_number),
    CONSTRAINT chk_landmark_coords_array CHECK (jsonb_typeof(landmark_coords) = 'array'),
    CONSTRAINT chk_computed_angles_object CHECK (jsonb_typeof(computed_angles) = 'object')
);

CREATE INDEX IF NOT EXISTS idx_telemetry_set_ts
    ON exercise_telemetry (set_id, timestamp_ms);

CREATE INDEX IF NOT EXISTS idx_telemetry_angles_gin
    ON exercise_telemetry USING GIN (computed_angles);

-- ----------------------------------------------------------------------------
-- 8. BASELINE FUNCTIONAL ASSESSMENTS (CRO 60-second Onboarding Scan)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS baseline_assessments (
    assessment_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id              UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    overall_mobility_score FLOAT NOT NULL CHECK (overall_mobility_score BETWEEN 0.0 AND 100.0),
    findings             JSONB NOT NULL DEFAULT '[]'::jsonb,
    protocol_version     VARCHAR(32) NOT NULL DEFAULT 'baseline-60s-v1',
    completed_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_findings_array CHECK (jsonb_typeof(findings) = 'array')
);

CREATE INDEX IF NOT EXISTS idx_baseline_assessments_user
    ON baseline_assessments (user_id, completed_at DESC);

-- ----------------------------------------------------------------------------
-- 9. TIER-2 ASYNC VLM QUALITATIVE ANALYSIS JOBS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vlm_analysis_jobs (
    job_id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id              UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    set_id               UUID REFERENCES workout_sets(set_id) ON DELETE SET NULL,
    status               vlm_job_status NOT NULL DEFAULT 'QUEUED',
    keyframe_payload     JSONB NOT NULL,
    qualitative_report   JSONB,
    latency_ms           INT CHECK (latency_ms IS NULL OR latency_ms >= 0),
    scoring_version      VARCHAR(32) NOT NULL DEFAULT 'vlm-qualitative-v1',
    error_message        TEXT,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at         TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_vlm_jobs_user_status
    ON vlm_analysis_jobs (user_id, status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 10. BIPA RETENTION PURGE HELPER (Run nightly via Cloud Scheduler / pg_cron)
-- Permanently removes expired biometric consent & associated telemetry.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION purge_expired_bipa_telemetry()
RETURNS INT AS $$
DECLARE
    deleted_rows INT := 0;
BEGIN
    DELETE FROM exercise_telemetry et
    USING workout_sets ws, workouts w
    WHERE et.set_id = ws.set_id
      AND ws.workout_id = w.workout_id
      AND w.user_id IN (
          SELECT b.user_id
          FROM bipa_consent_records b
          WHERE b.retention_due_date <= NOW()
             OR b.revoked_at IS NOT NULL
      );
    GET DIAGNOSTICS deleted_rows = ROW_COUNT;
    RETURN deleted_rows;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 11. SEED CORE EXERCISES (Deterministic FSM configs)
-- ----------------------------------------------------------------------------
INSERT INTO exercises (slug, name, category, primary_muscles, is_pro, fsm_config)
VALUES
(
    'bodyweight-squat',
    'Air Squat',
    'LOWER_BODY',
    ARRAY['quadriceps', 'gluteus_maximus', 'adductors', 'core'],
    FALSE,
    '{
        "mode": "FLEXION_FIRST",
        "primary_joint": "KNEE",
        "camera_plane": "SAGITTAL",
        "baseline_angle_deg": 170.0,
        "descent_threshold_deg": 155.0,
        "bottom_target_deg": 90.0,
        "tolerance_deg": 12.0,
        "warning_tolerance_deg": 20.0,
        "hysteresis_cooldown_ms": 400,
        "max_valgus_index": 0.18,
        "max_asymmetry_pct": 10.0,
        "min_visibility_confidence": 0.85
    }'::jsonb
),
(
    'overhead-shoulder-press',
    'Overhead Shoulder Press',
    'UPPER_BODY_PUSH',
    ARRAY['anterior_deltoid', 'medial_deltoid', 'triceps_brachii', 'upper_trapezius'],
    FALSE,
    '{
        "mode": "EXTENSION_FIRST",
        "primary_joint": "ELBOW",
        "camera_plane": "CORONAL",
        "baseline_angle_deg": 75.0,
        "descent_threshold_deg": 95.0,
        "bottom_target_deg": 165.0,
        "tolerance_deg": 12.0,
        "warning_tolerance_deg": 20.0,
        "hysteresis_cooldown_ms": 400,
        "max_valgus_index": 0.25,
        "max_asymmetry_pct": 10.0,
        "min_visibility_confidence": 0.85
    }'::jsonb
),
(
    'romanian-deadlift',
    'Romanian Deadlift',
    'POSTERIOR_CHAIN',
    ARRAY['hamstrings', 'gluteus_maximus', 'erector_spinae'],
    TRUE,
    '{
        "mode": "FLEXION_FIRST",
        "primary_joint": "HIP",
        "camera_plane": "SAGITTAL",
        "baseline_angle_deg": 172.0,
        "descent_threshold_deg": 155.0,
        "bottom_target_deg": 95.0,
        "tolerance_deg": 12.0,
        "warning_tolerance_deg": 18.0,
        "hysteresis_cooldown_ms": 400,
        "max_valgus_index": 0.20,
        "max_asymmetry_pct": 10.0,
        "min_visibility_confidence": 0.85
    }'::jsonb
),
(
    'push-up',
    'Strict Push-Up',
    'UPPER_BODY_PUSH',
    ARRAY['pectoralis_major', 'anterior_deltoid', 'triceps_brachii', 'core'],
    FALSE,
    '{
        "mode": "FLEXION_FIRST",
        "primary_joint": "ELBOW",
        "camera_plane": "SAGITTAL",
        "baseline_angle_deg": 168.0,
        "descent_threshold_deg": 150.0,
        "bottom_target_deg": 85.0,
        "tolerance_deg": 12.0,
        "warning_tolerance_deg": 20.0,
        "hysteresis_cooldown_ms": 400,
        "max_valgus_index": 0.25,
        "max_asymmetry_pct": 12.0,
        "min_visibility_confidence": 0.85
    }'::jsonb
),
(
    'pull-up',
    'Pull-ups',
    'UPPER_BODY_PULL',
    ARRAY['latissimus_dorsi', 'biceps_brachii', 'rhomboids', 'core'],
    FALSE,
    '{
        "mode": "FLEXION_FIRST",
        "primary_joint": "ELBOW",
        "camera_plane": "CORONAL",
        "baseline_angle_deg": 170.0,
        "descent_threshold_deg": 150.0,
        "bottom_target_deg": 70.0,
        "tolerance_deg": 12.0,
        "warning_tolerance_deg": 20.0,
        "hysteresis_cooldown_ms": 400,
        "max_valgus_index": 0.25,
        "max_asymmetry_pct": 10.0,
        "min_visibility_confidence": 0.85
    }'::jsonb
),
(
    'plank-hold',
    'Planks',
    'CORE',
    ARRAY['transverse_abdominis', 'rectus_abdominis', 'gluteus_maximus'],
    FALSE,
    '{
        "mode": "STATIC_HOLD",
        "primary_joint": "HIP",
        "camera_plane": "SAGITTAL",
        "alignment_min_deg": 165.0,
        "alignment_max_deg": 195.0,
        "tolerance_deg": 10.0,
        "min_visibility_confidence": 0.85
    }'::jsonb
),
(
    'crunches',
    'Crunches',
    'CORE',
    ARRAY['rectus_abdominis', 'obliques'],
    FALSE,
    '{
        "mode": "FLEXION_FIRST",
        "primary_joint": "HIP",
        "camera_plane": "SAGITTAL",
        "baseline_angle_deg": 170.0,
        "trunk_delta_target_deg": 25.0,
        "tolerance_deg": 8.0,
        "hysteresis_cooldown_ms": 400,
        "min_visibility_confidence": 0.80
    }'::jsonb
),
(
    'jumping-jacks',
    'Jumping Jacks',
    'CARDIO_HIIT',
    ARRAY['deltoids', 'calves', 'hip_abductors', 'core'],
    FALSE,
    '{
        "mode": "EXTENSION_FIRST",
        "primary_joint": "SHOULDER",
        "camera_plane": "CORONAL",
        "baseline_angle_deg": 20.0,
        "bottom_target_deg": 165.0,
        "min_stance_ratio": 1.35,
        "max_asymmetry_pct": 14.0,
        "hysteresis_cooldown_ms": 250,
        "min_visibility_confidence": 0.80
    }'::jsonb
)
ON CONFLICT (slug) DO NOTHING;

COMMIT;
