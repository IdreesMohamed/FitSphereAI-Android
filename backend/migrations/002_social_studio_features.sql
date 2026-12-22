-- ============================================================================
-- FitSphere AI — Social, Studio Recording, Messaging Requests & Daily Tasks DDL
-- PostgreSQL 15+ mirror of backend/app/social_db.py
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS platform_profiles (
    user_id            TEXT PRIMARY KEY,
    name               VARCHAR(120) NOT NULL,
    handle             VARCHAR(80) UNIQUE NOT NULL,
    email              VARCHAR(255) NOT NULL,
    avatar_url         TEXT,
    bio                TEXT DEFAULT '',
    fitness_interests  JSONB NOT NULL DEFAULT '[]'::jsonb,
    fitness_goals      TEXT DEFAULT '',
    tier               VARCHAR(32) NOT NULL DEFAULT 'Pro',
    guild              VARCHAR(120) DEFAULT 'Chicago Loop Guild',
    global_rank        INT NOT NULL DEFAULT 100,
    lifetime_reps      INT NOT NULL DEFAULT 0,
    lifetime_tonnage_kg FLOAT NOT NULL DEFAULT 0,
    streak_days        INT NOT NULL DEFAULT 0,
    avg_form_score     FLOAT NOT NULL DEFAULT 90.0,
    consistency_index  INT NOT NULL DEFAULT 85,
    readiness_score    INT NOT NULL DEFAULT 85,
    daily_points       INT NOT NULL DEFAULT 0,
    is_friend          BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workout_videos (
    video_id       TEXT PRIMARY KEY,
    user_id        TEXT NOT NULL REFERENCES platform_profiles(user_id) ON DELETE CASCADE,
    exercise_id    VARCHAR(40) NOT NULL,
    title          VARCHAR(160) NOT NULL,
    video_url      TEXT NOT NULL,
    duration_sec   INT NOT NULL DEFAULT 0,
    reps           INT NOT NULL DEFAULT 0,
    form_score     FLOAT NOT NULL DEFAULT 90.0,
    notes          TEXT DEFAULT '',
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS community_posts (
    post_id       TEXT PRIMARY KEY,
    user_id       TEXT NOT NULL REFERENCES platform_profiles(user_id) ON DELETE CASCADE,
    exercise_id   VARCHAR(40) NOT NULL DEFAULT 'squats',
    title         VARCHAR(160) NOT NULL,
    caption       TEXT NOT NULL,
    media_type    VARCHAR(20) NOT NULL DEFAULT 'skeleton',
    media_url     TEXT,
    form_score    FLOAT NOT NULL DEFAULT 92.0,
    volume_label  VARCHAR(80) DEFAULT '',
    share_count   INT NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS post_likes (
    post_id     TEXT NOT NULL REFERENCES community_posts(post_id) ON DELETE CASCADE,
    user_id     TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS post_saves (
    post_id     TEXT NOT NULL REFERENCES community_posts(post_id) ON DELETE CASCADE,
    user_id     TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS post_comments (
    comment_id  TEXT PRIMARY KEY,
    post_id     TEXT NOT NULL REFERENCES community_posts(post_id) ON DELETE CASCADE,
    user_id     TEXT NOT NULL REFERENCES platform_profiles(user_id) ON DELETE CASCADE,
    body        TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS community_challenges (
    challenge_id   TEXT PRIMARY KEY,
    creator_id     TEXT NOT NULL REFERENCES platform_profiles(user_id) ON DELETE CASCADE,
    name           VARCHAR(160) NOT NULL,
    description    TEXT NOT NULL,
    exercise_id    VARCHAR(40) NOT NULL,
    cadence        VARCHAR(20) NOT NULL DEFAULT 'Weekly',
    duration_days  INT NOT NULL DEFAULT 7,
    target_value   INT NOT NULL DEFAULT 100,
    target_unit    VARCHAR(32) NOT NULL DEFAULT 'reps',
    rules          TEXT NOT NULL,
    badge_name     VARCHAR(80) NOT NULL DEFAULT 'Form Finisher',
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS challenge_participants (
    challenge_id  TEXT NOT NULL REFERENCES community_challenges(challenge_id) ON DELETE CASCADE,
    user_id       TEXT NOT NULL,
    progress      INT NOT NULL DEFAULT 0,
    completed     BOOLEAN NOT NULL DEFAULT FALSE,
    joined_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (challenge_id, user_id)
);

CREATE TABLE IF NOT EXISTS message_threads (
    thread_id    TEXT PRIMARY KEY,
    user_a_id    TEXT NOT NULL,
    user_b_id    TEXT NOT NULL,
    is_ai_coach  BOOLEAN NOT NULL DEFAULT FALSE,
    status       VARCHAR(20) NOT NULL DEFAULT 'ACCEPTED',
    initiator_id TEXT NOT NULL,
    intro_text   TEXT DEFAULT '',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS direct_messages (
    message_id  TEXT PRIMARY KEY,
    thread_id   TEXT NOT NULL REFERENCES message_threads(thread_id) ON DELETE CASCADE,
    sender_id   TEXT NOT NULL,
    body        TEXT NOT NULL,
    card_json   JSONB,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS daily_task_completions (
    user_id       TEXT NOT NULL,
    task_date     DATE NOT NULL,
    task_id       TEXT NOT NULL,
    points_earned INT NOT NULL DEFAULT 0,
    completed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, task_date, task_id)
);

COMMIT;
