"use client";

export function getApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "");
  }
  if (typeof window !== "undefined") {
    const host = window.location.hostname || "127.0.0.1";
    return `http://${host}:8000`;
  }
  return "http://127.0.0.1:8000";
}

export function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("blob:") || url.startsWith("data:")) {
    return url;
  }
  return `${getApiBaseUrl()}${url.startsWith("/") ? "" : "/"}${url}`;
}

export interface ApiProfile {
  user_id: string;
  name: string;
  handle: string;
  email: string;
  avatar_url: string | null;
  bio: string;
  fitness_interests: string[];
  fitness_goals: string;
  tier: "Pro" | "Trial" | "Starter";
  guild: string;
  global_rank: number;
  lifetime_reps: number;
  lifetime_tonnage_kg: number;
  streak_days: number;
  avg_form_score: number;
  consistency_index: number;
  readiness_score: number;
  daily_points: number;
  is_friend: boolean;
  saved_posts_count?: number;
  workout_videos?: ApiWorkoutVideo[];
  rank?: number;
}

export interface ApiWorkoutVideo {
  video_id: string;
  user_id: string;
  exercise_id: string;
  title: string;
  video_url: string;
  duration_sec: number;
  reps: number;
  form_score: number;
  notes: string;
  created_at: string;
}

export interface ApiComment {
  comment_id: string;
  post_id: string;
  user_id: string;
  body: string;
  created_at: string;
  author_name: string;
  author_handle: string;
  author_avatar: string | null;
}

export interface ApiPost {
  post_id: string;
  user_id: string;
  author_name: string;
  author_handle: string;
  author_avatar: string | null;
  exercise_id: string;
  title: string;
  caption: string;
  media_type: "image" | "video" | "skeleton" | "none";
  media_url: string | null;
  form_score: number;
  volume_label: string;
  like_count: number;
  save_count: number;
  share_count: number;
  comment_count: number;
  liked_by_me: boolean;
  saved_by_me: boolean;
  comments: ApiComment[];
  created_at: string;
}

export interface ApiChallenge {
  challenge_id: string;
  creator_id: string;
  creator_name: string;
  name: string;
  description: string;
  exercise_id: string;
  cadence: "Daily" | "Weekly" | "Monthly";
  duration_days: number;
  target_value: number;
  target_unit: string;
  rules: string;
  badge_name: string;
  participants: number;
  joined: boolean;
  progress: number;
  completed: boolean;
  created_at: string;
}

export interface ApiMessageCard {
  title: string;
  exercise: string;
  reps: string;
  score: number;
  note: string;
}

export interface ApiMessageItem {
  message_id: string;
  sender_id: string;
  body: string;
  card: ApiMessageCard | null;
  created_at: string;
}

export interface ApiThread {
  thread_id: string;
  status: "ACCEPTED" | "PENDING" | "REJECTED";
  is_ai_coach: boolean;
  initiator_id: string;
  intro_text: string;
  other_user: {
    user_id: string;
    name: string;
    handle: string;
    avatar_url: string | null;
    bio?: string;
    guild?: string;
  };
  updated_at: string;
  messages: ApiMessageItem[];
}

export interface ApiMessagesOverview {
  accepted_threads: ApiThread[];
  incoming_requests: ApiThread[];
  outgoing_requests: ApiThread[];
}

export interface ApiAdvisorResponse {
  reply: string;
  spoken_cue: string;
  recommendations: Array<{ exercise: string; label: string; detail: string }>;
  source: string;
}

export interface ApiDailyTasksSummary {
  date: string;
  total_points: number;
  streak_days: number;
  completed_count: number;
  total_tasks: number;
  tasks: Array<{
    task_id: string;
    title: string;
    points: number;
    type: string;
    completed: boolean;
  }>;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err?.detail) detail = String(err.detail);
    } catch {
      // ignore parse failure
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const platformApi = {
  uploadMedia(file: File | Blob, filename?: string): Promise<{ url: string; filename: string; media_type: "image" | "video"; size_bytes: number }> {
    const fd = new FormData();
    if (file instanceof File) {
      fd.append("file", file);
    } else {
      fd.append("file", file, filename || "workout-recording.webm");
    }
    return requestJson("/v1/uploads", { method: "POST", body: fd });
  },

  listProfiles(): Promise<ApiProfile[]> {
    return requestJson("/v1/profiles");
  },

  getProfile(userId: string): Promise<ApiProfile> {
    return requestJson(`/v1/profiles/${encodeURIComponent(userId)}`);
  },

  updateProfile(
    userId: string,
    payload: Partial<Pick<ApiProfile, "name" | "handle" | "bio" | "fitness_interests" | "fitness_goals" | "avatar_url" | "guild">>
  ): Promise<ApiProfile> {
    return requestJson(`/v1/profiles/${encodeURIComponent(userId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  getLeaderboard(scope: "global" | "friends" | "guilds"): Promise<{ scope: string; entries: Array<Record<string, unknown>> }> {
    return requestJson(`/v1/leaderboard?scope=${scope}`);
  },

  listWorkoutVideos(userId: string): Promise<ApiWorkoutVideo[]> {
    return requestJson(`/v1/workout-videos?user_id=${encodeURIComponent(userId)}`);
  },

  createWorkoutVideo(payload: {
    user_id: string;
    exercise_id: string;
    title: string;
    video_url: string;
    duration_sec: number;
    reps: number;
    form_score: number;
    notes?: string;
  }): Promise<ApiWorkoutVideo> {
    return requestJson("/v1/workout-videos", { method: "POST", body: JSON.stringify(payload) });
  },

  deleteWorkoutVideo(videoId: string, userId: string): Promise<{ deleted: boolean }> {
    return requestJson(`/v1/workout-videos/${encodeURIComponent(videoId)}?user_id=${encodeURIComponent(userId)}`, {
      method: "DELETE",
    });
  },

  listPosts(userId: string, savedOnly = false): Promise<ApiPost[]> {
    return requestJson(`/v1/posts?user_id=${encodeURIComponent(userId)}&saved_only=${savedOnly}`);
  },

  createPost(payload: {
    user_id: string;
    exercise_id: string;
    title: string;
    caption: string;
    media_type: "image" | "video" | "skeleton" | "none";
    media_url?: string | null;
    form_score?: number;
    volume_label?: string;
  }): Promise<ApiPost> {
    return requestJson("/v1/posts", { method: "POST", body: JSON.stringify(payload) });
  },

  toggleLike(postId: string, userId: string): Promise<{ liked_by_me: boolean; like_count: number }> {
    return requestJson(`/v1/posts/${encodeURIComponent(postId)}/like`, {
      method: "POST",
      body: JSON.stringify({ user_id: userId }),
    });
  },

  toggleSave(postId: string, userId: string): Promise<{ saved_by_me: boolean; save_count: number }> {
    return requestJson(`/v1/posts/${encodeURIComponent(postId)}/save`, {
      method: "POST",
      body: JSON.stringify({ user_id: userId }),
    });
  },

  sharePost(postId: string): Promise<{ share_count: number; share_text: string }> {
    return requestJson(`/v1/posts/${encodeURIComponent(postId)}/share`, { method: "POST" });
  },

  addComment(postId: string, userId: string, body: string): Promise<ApiComment> {
    return requestJson(`/v1/posts/${encodeURIComponent(postId)}/comments`, {
      method: "POST",
      body: JSON.stringify({ user_id: userId, body }),
    });
  },

  listChallenges(userId: string): Promise<ApiChallenge[]> {
    return requestJson(`/v1/challenges?user_id=${encodeURIComponent(userId)}`);
  },

  createChallenge(payload: {
    creator_id: string;
    name: string;
    description: string;
    exercise_id: string;
    cadence: "Daily" | "Weekly" | "Monthly";
    duration_days: number;
    target_value: number;
    target_unit: string;
    rules: string;
    badge_name: string;
  }): Promise<ApiChallenge> {
    return requestJson("/v1/challenges", { method: "POST", body: JSON.stringify(payload) });
  },

  toggleJoinChallenge(challengeId: string, userId: string): Promise<ApiChallenge> {
    return requestJson(`/v1/challenges/${encodeURIComponent(challengeId)}/join`, {
      method: "POST",
      body: JSON.stringify({ user_id: userId }),
    });
  },

  logChallengeProgress(challengeId: string, userId: string, delta: number): Promise<ApiChallenge> {
    return requestJson(`/v1/challenges/${encodeURIComponent(challengeId)}/progress`, {
      method: "POST",
      body: JSON.stringify({ user_id: userId, delta }),
    });
  },

  getMessagesOverview(userId: string): Promise<ApiMessagesOverview> {
    return requestJson(`/v1/messages/overview?user_id=${encodeURIComponent(userId)}`);
  },

  sendMessageRequest(fromUserId: string, toUserId: string, introText: string): Promise<ApiThread> {
    return requestJson("/v1/messages/requests", {
      method: "POST",
      body: JSON.stringify({ from_user_id: fromUserId, to_user_id: toUserId, intro_text: introText }),
    });
  },

  respondMessageRequest(threadId: string, userId: string, action: "accept" | "reject"): Promise<ApiThread> {
    return requestJson(`/v1/messages/requests/${encodeURIComponent(threadId)}/respond`, {
      method: "POST",
      body: JSON.stringify({ user_id: userId, action }),
    });
  },

  sendThreadMessage(threadId: string, senderId: string, body: string): Promise<ApiThread> {
    return requestJson(`/v1/messages/threads/${encodeURIComponent(threadId)}/send`, {
      method: "POST",
      body: JSON.stringify({ sender_id: senderId, body }),
    });
  },

  askAdvisor(userId: string, prompt: string): Promise<ApiAdvisorResponse> {
    return requestJson("/v1/advisor/chat", {
      method: "POST",
      body: JSON.stringify({ user_id: userId, prompt }),
    });
  },

  getDailyTasks(userId: string): Promise<ApiDailyTasksSummary> {
    return requestJson(`/v1/daily-tasks?user_id=${encodeURIComponent(userId)}`);
  },

  completeDailyTask(taskId: string, userId: string): Promise<{ awarded_points: number; already_completed: boolean; summary: ApiDailyTasksSummary }> {
    return requestJson(`/v1/daily-tasks/${encodeURIComponent(taskId)}/complete`, {
      method: "POST",
      body: JSON.stringify({ user_id: userId }),
    });
  },

  register(payload: { name: string; email: string; password: string; handle?: string }): Promise<{ access_token: string; token_type: string; user: ApiProfile }> {
    return requestJson("/v1/auth/register", { method: "POST", body: JSON.stringify(payload) });
  },

  login(payload: { email: string; password: string }): Promise<{ access_token: string; token_type: string; user: ApiProfile }> {
    return requestJson("/v1/auth/login", { method: "POST", body: JSON.stringify(payload) });
  },

  getMe(token: string): Promise<ApiProfile> {
    return requestJson("/v1/auth/me", { headers: { Authorization: `Bearer ${token}` } });
  },

  getProfileAnalytics(userId: string): Promise<{
    user_id: string;
    radar: Array<{ label: string; value: number }>;
    history: Array<{ id: string; date: string; exercise: string; reps: string; accuracy: string; notes: string }>;
    video_count: number;
    completed_tasks_total: number;
  }> {
    return requestJson(`/v1/profiles/${encodeURIComponent(userId)}/analytics`);
  },
};
