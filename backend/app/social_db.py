"""Local persistent SQLite store backing Profiles, Posts, Media Uploads,
Workout Videos, Challenges, Message Requests/Threads, and Daily Fitness Tasks.
Mirrors migrations/002_social_studio_features.sql so PostgreSQL can swap in cleanly.
"""

from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent / "fitsphere_platform.db"
UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

_LOCK = threading.RLock()


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_social_db() -> None:
    with _LOCK:
        conn = get_conn()
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS platform_profiles (
                    user_id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    handle TEXT UNIQUE NOT NULL,
                    email TEXT NOT NULL,
                    avatar_url TEXT,
                    bio TEXT DEFAULT '',
                    fitness_interests TEXT NOT NULL DEFAULT '[]',
                    fitness_goals TEXT DEFAULT '',
                    tier TEXT NOT NULL DEFAULT 'Pro',
                    guild TEXT DEFAULT 'Chicago Loop Guild',
                    global_rank INTEGER NOT NULL DEFAULT 100,
                    lifetime_reps INTEGER NOT NULL DEFAULT 0,
                    lifetime_tonnage_kg REAL NOT NULL DEFAULT 0,
                    streak_days INTEGER NOT NULL DEFAULT 0,
                    avg_form_score REAL NOT NULL DEFAULT 90.0,
                    consistency_index INTEGER NOT NULL DEFAULT 85,
                    readiness_score INTEGER NOT NULL DEFAULT 85,
                    daily_points INTEGER NOT NULL DEFAULT 0,
                    is_friend INTEGER NOT NULL DEFAULT 0,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS workout_videos (
                    video_id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL REFERENCES platform_profiles(user_id) ON DELETE CASCADE,
                    exercise_id TEXT NOT NULL,
                    title TEXT NOT NULL,
                    video_url TEXT NOT NULL,
                    duration_sec INTEGER NOT NULL DEFAULT 0,
                    reps INTEGER NOT NULL DEFAULT 0,
                    form_score REAL NOT NULL DEFAULT 90.0,
                    notes TEXT DEFAULT '',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS community_posts (
                    post_id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL REFERENCES platform_profiles(user_id) ON DELETE CASCADE,
                    exercise_id TEXT NOT NULL DEFAULT 'squats',
                    title TEXT NOT NULL,
                    caption TEXT NOT NULL,
                    media_type TEXT NOT NULL DEFAULT 'skeleton',
                    media_url TEXT,
                    form_score REAL NOT NULL DEFAULT 92.0,
                    volume_label TEXT DEFAULT '',
                    share_count INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS post_likes (
                    post_id TEXT NOT NULL REFERENCES community_posts(post_id) ON DELETE CASCADE,
                    user_id TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    PRIMARY KEY (post_id, user_id)
                );

                CREATE TABLE IF NOT EXISTS post_saves (
                    post_id TEXT NOT NULL REFERENCES community_posts(post_id) ON DELETE CASCADE,
                    user_id TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    PRIMARY KEY (post_id, user_id)
                );

                CREATE TABLE IF NOT EXISTS post_comments (
                    comment_id TEXT PRIMARY KEY,
                    post_id TEXT NOT NULL REFERENCES community_posts(post_id) ON DELETE CASCADE,
                    user_id TEXT NOT NULL REFERENCES platform_profiles(user_id) ON DELETE CASCADE,
                    body TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS community_challenges (
                    challenge_id TEXT PRIMARY KEY,
                    creator_id TEXT NOT NULL REFERENCES platform_profiles(user_id) ON DELETE CASCADE,
                    name TEXT NOT NULL,
                    description TEXT NOT NULL,
                    exercise_id TEXT NOT NULL,
                    cadence TEXT NOT NULL DEFAULT 'Weekly',
                    duration_days INTEGER NOT NULL DEFAULT 7,
                    target_value INTEGER NOT NULL DEFAULT 100,
                    target_unit TEXT NOT NULL DEFAULT 'reps',
                    rules TEXT NOT NULL,
                    badge_name TEXT NOT NULL DEFAULT 'Form Finisher',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS challenge_participants (
                    challenge_id TEXT NOT NULL REFERENCES community_challenges(challenge_id) ON DELETE CASCADE,
                    user_id TEXT NOT NULL,
                    progress INTEGER NOT NULL DEFAULT 0,
                    completed INTEGER NOT NULL DEFAULT 0,
                    joined_at TEXT NOT NULL,
                    PRIMARY KEY (challenge_id, user_id)
                );

                CREATE TABLE IF NOT EXISTS message_threads (
                    thread_id TEXT PRIMARY KEY,
                    user_a_id TEXT NOT NULL,
                    user_b_id TEXT NOT NULL,
                    is_ai_coach INTEGER NOT NULL DEFAULT 0,
                    status TEXT NOT NULL DEFAULT 'ACCEPTED',
                    initiator_id TEXT NOT NULL,
                    intro_text TEXT DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS direct_messages (
                    message_id TEXT PRIMARY KEY,
                    thread_id TEXT NOT NULL REFERENCES message_threads(thread_id) ON DELETE CASCADE,
                    sender_id TEXT NOT NULL,
                    body TEXT NOT NULL,
                    card_json TEXT,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS daily_task_completions (
                    user_id TEXT NOT NULL,
                    task_date TEXT NOT NULL,
                    task_id TEXT NOT NULL,
                    points_earned INTEGER NOT NULL DEFAULT 0,
                    completed_at TEXT NOT NULL,
                    PRIMARY KEY (user_id, task_date, task_id)
                );
                """
            )
            # Safe additive column migration for existing local SQLite DBs
            cols = {
                r["name"]
                for r in conn.execute("PRAGMA table_info(platform_profiles)").fetchall()
            }
            if "password_hash" not in cols:
                conn.execute("ALTER TABLE platform_profiles ADD COLUMN password_hash TEXT")
            _seed_if_empty(conn)
            conn.commit()
        finally:
            conn.close()


def _seed_if_empty(conn: sqlite3.Connection) -> None:
    count = conn.execute("SELECT COUNT(*) FROM platform_profiles").fetchone()[0]
    if count > 0:
        return

    ts = now_iso()
    profiles = [
        (
            "u-maya",
            "Maya Patel",
            "@mayamoves",
            "maya@fitsphere.ai",
            None,
            "Building pain-free squat depth, clean pull-ups, and calm daily consistency.",
            json.dumps(["Squats & Mobility", "Core Stability", "Calisthenics"]),
            "Hit 96% average squat form score and unlock 3-minute plank hold.",
            "Pro",
            "Chicago Loop Guild",
            4,
            18420,
            64280.0,
            19,
            93.6,
            91,
            88,
            140,
            0,
            ts,
        ),
        (
            "u-elena",
            "Elena Rivera",
            "@elenaflows",
            "elena@fitsphere.ai",
            None,
            "Mobility specialist & biomechanics coach focused on deep squats and longevity.",
            json.dumps(["Mobility & Hips", "Squats & Legs", "Rehab"]),
            "Mentor 500 athletes toward zero knee valgus.",
            "Pro",
            "Austin Mobility Lab",
            1,
            24180,
            82400.0,
            29,
            98.4,
            96,
            94,
            320,
            1,
            ts,
        ),
        (
            "u-kenji",
            "Kenji Takahashi",
            "@kenjibar",
            "kenji@fitsphere.ai",
            None,
            "Strict calisthenics athlete. Full dead-hang reps only, zero kipping.",
            json.dumps(["Calisthenics", "Pull-ups", "Core"]),
            "Complete 25 consecutive strict form pull-ups.",
            "Pro",
            "Tokyo Calisthenics",
            2,
            19440,
            51200.0,
            24,
            97.9,
            94,
            91,
            280,
            0,
            ts,
        ),
        (
            "u-sonia",
            "Sonia Kowalski",
            "@soniastrong",
            "sonia@fitsphere.ai",
            None,
            "Strength & tempo specialist obsessed with symmetrical bilateral control.",
            json.dumps(["Powerlifting", "Squats & Legs", "Recovery"]),
            "Keep L/R asymmetry below 3% across working sets.",
            "Pro",
            "Warsaw Strength Co.",
            3,
            21090,
            96300.0,
            22,
            97.2,
            95,
            90,
            250,
            0,
            ts,
        ),
        (
            "u-marcus",
            "Marcus Chen",
            "@marcuschen",
            "marcus@fitsphere.ai",
            None,
            "Hybrid runner and bodyweight lifter tracking weekly form streaks.",
            json.dumps(["Cardio & HIIT", "Push-ups", "Squats"]),
            "Run a sub-22 5K while maintaining 93%+ squat accuracy.",
            "Trial",
            "SF Bay Athletic",
            5,
            28700,
            71500.0,
            14,
            92.8,
            89,
            84,
            180,
            1,
            ts,
        ),
        (
            "u-priya",
            "Priya Nair",
            "@priyacore",
            "priya@fitsphere.ai",
            None,
            "Physiotherapy researcher sharing neck-safe core routines and posture tips.",
            json.dumps(["Core", "Rehab", "Mobility & Hips"]),
            "Help beginners build pain-free spinal bracing.",
            "Pro",
            "Chicago Loop Guild",
            6,
            12950,
            34200.0,
            11,
            91.5,
            87,
            86,
            210,
            1,
            ts,
        ),
        (
            "u-ai",
            "FitSphere AI Coach",
            "@fitsphere_ai",
            "coach@fitsphere.ai",
            None,
            "Your personalized AI biomechanics & fitness advisor.",
            json.dumps(["Biomechanics", "Mobility", "Form Coaching"]),
            "Deliver calm, evidence-backed coaching tailored to your activity.",
            "Pro",
            "FitSphere Official",
            0,
            0,
            0.0,
            365,
            100.0,
            100,
            100,
            0,
            1,
            ts,
        ),
    ]
    conn.executemany(
        """
        INSERT INTO platform_profiles (
            user_id, name, handle, email, avatar_url, bio, fitness_interests,
            fitness_goals, tier, guild, global_rank, lifetime_reps,
            lifetime_tonnage_kg, streak_days, avg_form_score, consistency_index,
            readiness_score, daily_points, is_friend, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        profiles,
    )

    posts = [
        (
            "p-1",
            "u-elena",
            "squats",
            "3×15 Deep Air Squats — Zero Valgus",
            "Added 2 minutes of banded ankle work before recording this anonymized skeletal replay. Depth hit 88° smoothly on every rep!",
            "skeleton",
            None,
            97.0,
            "45 Valid Reps",
            4,
            "2026-12-22T07:15:00+00:00",
        ),
        (
            "p-2",
            "u-marcus",
            "pushups",
            "Tempo Push-ups (45° Elbow Tuck)",
            "Focused on keeping elbows under 60° and zero hip sag during the final 4 reps. Privacy-first mesh only — zero raw video shared.",
            "skeleton",
            None,
            94.0,
            "36 Valid Reps",
            2,
            "2026-12-22T05:30:00+00:00",
        ),
        (
            "p-3",
            "u-priya",
            "planks",
            "Iron Plank Isometric Hold",
            "Held neutral 179° hip line for 90 seconds without piking. Calm breathwork makes the difference.",
            "skeleton",
            None,
            96.0,
            "90s Static Hold",
            7,
            "2026-12-21T19:00:00+00:00",
        ),
    ]
    conn.executemany(
        """
        INSERT INTO community_posts (
            post_id, user_id, exercise_id, title, caption, media_type, media_url,
            form_score, volume_label, share_count, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        posts,
    )
    conn.executemany(
        "INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)",
        [
            ("p-1", "u-marcus", ts),
            ("p-1", "u-priya", ts),
            ("p-1", "u-kenji", ts),
            ("p-2", "u-elena", ts),
            ("p-3", "u-maya", ts),
            ("p-3", "u-elena", ts),
        ],
    )
    conn.executemany(
        "INSERT INTO post_comments (comment_id, post_id, user_id, body, created_at) VALUES (?, ?, ?, ?, ?)",
        [
            ("c-1", "p-1", "u-marcus", "Rock-solid knee tracking on the concentric!", ts),
            ("c-2", "p-2", "u-maya", "Super crisp spinal line!", ts),
        ],
    )

    challenges = [
        (
            "squat-100",
            "u-elena",
            "Perfect Form 100-Squat Challenge",
            "Accumulate 100 strict-depth squats this week without letting knee valgus spike.",
            "squats",
            "Weekly",
            7,
            100,
            "reps",
            "Min 90% Form Score · Knee angle <= 90° at bottom",
            "Depth Master",
            ts,
        ),
        (
            "plank-3m",
            "u-priya",
            "Iron Plank 3-Min Hold",
            "Build rock-solid core endurance with aligned isometric holds totaling 180 seconds.",
            "planks",
            "Monthly",
            30,
            180,
            "sec",
            "Hip angle strictly between 165° and 195°",
            "Core Anchor",
            ts,
        ),
        (
            "pushup-50",
            "u-marcus",
            "Zero-Flare 50 Push-up Sprint",
            "Hit 50 clean push-ups keeping elbows tucked and hips aligned.",
            "pushups",
            "Weekly",
            7,
            50,
            "reps",
            "Elbow flare <= 75° · Neutral spinal line",
            "Clean Press",
            ts,
        ),
        (
            "pullup-20",
            "u-kenji",
            "Strict Hang Pull-Up Ladder",
            "Complete 20 dead-hang pull-ups with zero momentum kipping.",
            "pullups",
            "Monthly",
            30,
            20,
            "reps",
            "Elbow extension >= 160° at bottom · Zero kip",
            "Vertical Precision",
            ts,
        ),
    ]
    conn.executemany(
        """
        INSERT INTO community_challenges (
            challenge_id, creator_id, name, description, exercise_id, cadence,
            duration_days, target_value, target_unit, rules, badge_name, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        challenges,
    )
    conn.executemany(
        "INSERT INTO challenge_participants (challenge_id, user_id, progress, completed, joined_at) VALUES (?, ?, ?, ?, ?)",
        [
            ("squat-100", "u-maya", 72, 0, ts),
            ("squat-100", "u-elena", 100, 1, ts),
            ("squat-100", "u-marcus", 55, 0, ts),
            ("plank-3m", "u-maya", 105, 0, ts),
            ("plank-3m", "u-priya", 180, 1, ts),
            ("pushup-50", "u-marcus", 34, 0, ts),
            ("pullup-20", "u-kenji", 20, 1, ts),
        ],
    )

    # Seed Accepted AI Coach thread + Accepted Elena thread + Incoming Pending Request from Kenji & Sonia!
    threads = [
        ("t-ai", "u-maya", "u-ai", 1, "ACCEPTED", "u-ai", "Welcome to FitSphere AI!", ts, ts),
        ("t-elena", "u-maya", "u-elena", 0, "ACCEPTED", "u-elena", "Hey Maya!", ts, ts),
        (
            "req-kenji",
            "u-kenji",
            "u-maya",
            0,
            "PENDING",
            "u-kenji",
            "Hey Maya! Saw your clean squat form score — want to compare strict pull-up mobility drills?",
            ts,
            ts,
        ),
        (
            "req-sonia",
            "u-sonia",
            "u-maya",
            0,
            "PENDING",
            "u-sonia",
            "Hi! Inviting you to our bilateral symmetry check-in thread.",
            ts,
            ts,
        ),
    ]
    conn.executemany(
        """
        INSERT INTO message_threads (
            thread_id, user_a_id, user_b_id, is_ai_coach, status, initiator_id,
            intro_text, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        threads,
    )

    messages = [
        (
            "m-ai-1",
            "t-ai",
            "u-ai",
            "Good morning Maya! Your squat depth improved by 6° this week. Here is your verified Set 3 scorecard:",
            json.dumps(
                {
                    "title": "Kinematic Scorecard",
                    "exercise": "Air Squats • Set 3",
                    "reps": "15 / 15 Valid",
                    "score": 94,
                    "note": "Zero knee valgus spikes · 2.4% L/R asymmetry",
                }
            ),
            "2026-12-22T08:10:00+00:00",
        ),
        (
            "m-ai-2",
            "t-ai",
            "u-maya",
            "Thanks! What should I focus on today?",
            None,
            "2026-12-22T08:12:00+00:00",
        ),
        (
            "m-ai-3",
            "t-ai",
            "u-ai",
            "Start with 2 sets of Push-ups keeping elbows under 60°, then finish with a 60s Plank hold.",
            None,
            "2026-12-22T08:12:20+00:00",
        ),
        (
            "m-elena-1",
            "t-elena",
            "u-elena",
            "I reviewed your latest squat session — your ankle dorsiflexion work is clearly paying off!",
            None,
            "2026-12-21T16:40:00+00:00",
        ),
        (
            "m-kenji-1",
            "req-kenji",
            "u-kenji",
            "Hey Maya! Saw your clean squat form score — want to compare strict pull-up mobility drills?",
            None,
            "2026-12-22T06:00:00+00:00",
        ),
        (
            "m-sonia-1",
            "req-sonia",
            "u-sonia",
            "Hi! Inviting you to our bilateral symmetry check-in thread.",
            None,
            "2026-12-22T07:45:00+00:00",
        ),
    ]
    conn.executemany(
        """
        INSERT INTO direct_messages (message_id, thread_id, sender_id, body, card_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        messages,
    )
