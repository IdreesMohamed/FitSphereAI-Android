"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Award,
  Bookmark,
  Copy,
  Heart,
  ImagePlus,
  Loader2,
  MessageCircle,
  Send,
  Share2,
  ShieldCheck,
  Video,
  X,
} from "lucide-react";
import { useAppState, type ExerciseId } from "@/lib/appState";
import { platformApi, resolveMediaUrl, type ApiPost } from "@/lib/api";
import { EXERCISE_LIST } from "@/lib/exercises";
import { GlassCard, PrimaryGlowButton, SoftAzureButton } from "../shared/MotionPrimitives";
import { SkeletonCanvas } from "../shared/SkeletonCanvas";

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function PostsPage() {
  const { user, launchStudioWith, openUserProfile, highContrastSkeleton } = useAppState();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [posts, setPosts] = useState<ApiPost[]>([]);
  const [filter, setFilter] = useState<"all" | "saved">("all");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Composer state
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [exerciseId, setExerciseId] = useState<ExerciseId>("squats");
  const [volumeLabel, setVolumeLabel] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  // Comments drawer
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await platformApi.listPosts(user.userId, filter === "saved");
      setPosts(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load community posts.");
    } finally {
      setLoading(false);
    }
  }, [user.userId, filter]);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  const handlePickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const clearFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !caption.trim()) return;
    setPublishing(true);
    setErrorMsg(null);
    try {
      let mediaType: "image" | "video" | "skeleton" | "none" = "skeleton";
      let mediaUrl: string | null = null;
      if (selectedFile) {
        const up = await platformApi.uploadMedia(selectedFile);
        mediaType = up.media_type;
        mediaUrl = up.url;
      }
      const created = await platformApi.createPost({
        user_id: user.userId,
        exercise_id: exerciseId,
        title: title.trim(),
        caption: caption.trim(),
        media_type: mediaType,
        media_url: mediaUrl,
        form_score: user.avgFormScore,
        volume_label: volumeLabel.trim() || "Session Log",
      });
      setPosts((prev) => [created, ...prev]);
      setTitle("");
      setCaption("");
      setVolumeLabel("");
      clearFile();
      flash("Post published to community feed!");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to publish post.");
    } finally {
      setPublishing(false);
    }
  };

  const handleLike = async (postId: string) => {
    try {
      const res = await platformApi.toggleLike(postId, user.userId);
      setPosts((prev) =>
        prev.map((p) =>
          p.post_id === postId
            ? { ...p, liked_by_me: res.liked_by_me, like_count: res.like_count }
            : p
        )
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update like.");
    }
  };

  const handleSave = async (postId: string) => {
    try {
      const res = await platformApi.toggleSave(postId, user.userId);
      setPosts((prev) =>
        filter === "saved" && !res.saved_by_me
          ? prev.filter((p) => p.post_id !== postId)
          : prev.map((p) =>
              p.post_id === postId
                ? { ...p, saved_by_me: res.saved_by_me, save_count: res.save_count }
                : p
            )
      );
      flash(res.saved_by_me ? "Saved to your bookmarks." : "Removed from saved posts.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save post.");
    }
  };

  const handleShare = async (post: ApiPost) => {
    try {
      const res = await platformApi.sharePost(post.post_id);
      setPosts((prev) =>
        prev.map((p) => (p.post_id === post.post_id ? { ...p, share_count: res.share_count } : p))
      );
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(`${res.share_text} (${window.location.origin}/?post=${post.post_id})`);
      }
      flash("Post link copied & share count updated!");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not share post.");
    }
  };

  const handleAddComment = async (postId: string) => {
    const body = (commentDrafts[postId] ?? "").trim();
    if (!body) return;
    try {
      const created = await platformApi.addComment(postId, user.userId, body);
      setPosts((prev) =>
        prev.map((p) =>
          p.post_id === postId
            ? { ...p, comments: [...p.comments, created], comment_count: p.comment_count + 1 }
            : p
        )
      );
      setCommentDrafts((prev) => ({ ...prev, [postId]: "" }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not post comment.");
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-vitalityTeal">
            Fitness Community Feed
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slateNavy sm:text-3xl">
            Community Posts
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="glass-subtle inline-flex rounded-full p-1" role="tablist">
            {(["all", "saved"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={filter === tab}
                onClick={() => setFilter(tab)}
                className={`min-h-[38px] rounded-full px-4 text-xs font-bold capitalize transition ${
                  filter === tab ? "bg-brand-gradient text-white shadow-sm" : "text-slateGray hover:text-slateNavy"
                }`}
              >
                {tab === "all" ? "All Posts" : "Saved"}
              </button>
            ))}
          </div>
          <span className="hidden items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-vitalityTeal sm:inline-flex">
            <ShieldCheck className="h-4 w-4" />
            Photo, Video &amp; Mesh
          </span>
        </div>
      </div>

      {toast && (
        <div role="status" className="rounded-2xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-bold text-vitalityTeal">
          {toast}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-formError">
          {errorMsg}
        </div>
      )}

      {/* CREATE POST COMPOSER */}
      <GlassCard strong className="p-5">
        <form onSubmit={handlePublish} className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-slateNavy">Share Your Workout</span>
            <select
              aria-label="Tag exercise"
              value={exerciseId}
              onChange={(e) => setExerciseId(e.target.value as ExerciseId)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slateNavy"
            >
              {EXERCISE_LIST.map((ex) => (
                <option key={ex.id} value={ex.id}>{ex.name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Post title (e.g., 3×12 Strict Push-ups)"
              required
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slateNavy placeholder:text-slate-400 sm:col-span-2 focus:border-vitalityTeal focus:outline-none"
            />
            <input
              type="text"
              value={volumeLabel}
              onChange={(e) => setVolumeLabel(e.target.value)}
              placeholder="Volume (e.g., 36 Reps)"
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slateNavy placeholder:text-slate-400 focus:border-vitalityTeal focus:outline-none"
            />
          </div>

          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            rows={2}
            required
            placeholder="Share your form cue, progression note, or recovery tip..."
            className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-slateNavy placeholder:text-slate-400 focus:border-vitalityTeal focus:outline-none"
          />

          {previewUrl && selectedFile && (
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
              {selectedFile.type.startsWith("video/") ? (
                <video src={previewUrl} controls className="max-h-64 w-full object-contain" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewUrl} alt="Upload preview" className="max-h-64 w-full object-cover" />
              )}
              <button
                type="button"
                onClick={clearFile}
                aria-label="Remove uploaded media"
                className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slateNavy shadow-sm"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                onChange={handlePickFile}
                className="hidden"
                id="post-media-input"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="glass-subtle inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-xs font-bold text-slateNavy hover:border-vitalityTeal"
              >
                <ImagePlus className="h-4 w-4 text-vitalityTeal" />
                <Video className="h-4 w-4 text-azureSky" />
                Upload Photo / Video
              </button>
              {!selectedFile && (
                <span className="text-[11px] text-slateGray">Or leave empty for anonymized mesh replay</span>
              )}
            </div>

            <PrimaryGlowButton type="submit" disabled={publishing || !title.trim() || !caption.trim()} className="min-h-[44px] px-5 py-2 text-xs">
              {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              {publishing ? "Publishing..." : "Publish Post"}
            </PrimaryGlowButton>
          </div>
        </form>
      </GlassCard>

      {/* FEED */}
      {loading ? (
        <div className="flex items-center justify-center py-12 text-sm text-slateGray">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-vitalityTeal" />
          Loading community feed...
        </div>
      ) : posts.length === 0 ? (
        <GlassCard className="p-8 text-center text-sm text-slateGray">
          {filter === "saved" ? "No saved posts yet. Bookmark any post to find it here." : "No posts yet — publish the first workout above!"}
        </GlassCard>
      ) : (
        <div className="space-y-5">
          {posts.map((post) => {
            const mediaSrc = resolveMediaUrl(post.media_url);
            const avatarSrc = resolveMediaUrl(post.author_avatar);
            const commentsVisible = !!openComments[post.post_id];
            return (
              <GlassCard key={post.post_id} strong className="overflow-hidden p-5">
                {/* Author Row (Clickable -> Profile) */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => openUserProfile(post.user_id)}
                    className="flex items-center gap-3 text-left transition hover:opacity-80"
                  >
                    {avatarSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={avatarSrc} alt={post.author_name} className="h-11 w-11 rounded-2xl object-cover" />
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-azureWash text-xs font-extrabold text-azureDeep">
                        {initialsOf(post.author_name)}
                      </div>
                    )}
                    <div>
                      <div className="text-sm font-bold text-slateNavy">
                        {post.author_name}{" "}
                        <span className="font-medium text-slateGray">{post.author_handle}</span>
                      </div>
                      <div className="text-xs text-slateGray">
                        {new Date(post.created_at).toLocaleDateString()} {post.volume_label ? `• ${post.volume_label}` : ""}
                      </div>
                    </div>
                  </button>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-formPass tabular-nums">
                    <Award className="h-3.5 w-3.5" />
                    {post.form_score}% Form
                  </span>
                </div>

                <h2 className="mt-3 text-base font-bold text-slateNavy">{post.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-slateGray">{post.caption}</p>

                {/* Media Slot */}
                {post.media_type === "image" && mediaSrc && (
                  <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-50">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={mediaSrc} alt={post.title} className="max-h-[420px] w-full object-cover" />
                  </div>
                )}

                {post.media_type === "video" && mediaSrc && (
                  <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-50">
                    <video src={mediaSrc} controls className="max-h-[420px] w-full object-contain" />
                  </div>
                )}

                {post.media_type === "skeleton" && (
                  <div className="relative mt-4 aspect-[16/9] overflow-hidden rounded-2xl border border-slate-200/80">
                    <SkeletonCanvas
                      key={`${post.post_id}-${post.exercise_id}`}
                      exercise={(post.exercise_id in { squats: 1, pushups: 1, pullups: 1, planks: 1, crunches: 1, jumpingJacks: 1 } ? post.exercise_id : "squats") as ExerciseId}
                      playing
                      highContrast={highContrastSkeleton}
                      label={`Anonymized skeletal replay of ${post.title}`}
                    />
                    <div className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold text-slateNavy shadow-sm backdrop-blur-md">
                      Mesh Replay • Zero Raw Video
                    </div>
                  </div>
                )}

                {/* Working Actions: Like / Comment / Save / Share / Try */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleLike(post.post_id)}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition ${
                        post.liked_by_me
                          ? "bg-rose-50 text-formError ring-1 ring-rose-200"
                          : "glass-subtle text-slateGray hover:text-slateNavy"
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${post.liked_by_me ? "fill-formError" : ""}`} />
                      <span className="tabular-nums">{post.like_count}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setOpenComments((p) => ({ ...p, [post.post_id]: !p[post.post_id] }))}
                      className="glass-subtle inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-slateGray hover:text-slateNavy"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span className="tabular-nums">{post.comment_count}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleSave(post.post_id)}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition ${
                        post.saved_by_me
                          ? "bg-teal-50 text-vitalityTeal ring-1 ring-vitalityTeal/40"
                          : "glass-subtle text-slateGray hover:text-slateNavy"
                      }`}
                    >
                      <Bookmark className={`h-4 w-4 ${post.saved_by_me ? "fill-vitalityTeal" : ""}`} />
                      <span>{post.saved_by_me ? "Saved" : "Save"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleShare(post)}
                      className="glass-subtle inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-slateGray hover:text-slateNavy"
                    >
                      <Share2 className="h-4 w-4" />
                      <span className="tabular-nums">{post.share_count}</span>
                    </button>
                  </div>

                  <SoftAzureButton
                    className="min-h-[44px] px-4 py-2 text-xs"
                    onClick={() => launchStudioWith(post.exercise_id as ExerciseId, "challenge")}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Try Workout
                  </SoftAzureButton>
                </div>

                {/* Persistent Comment Thread */}
                {commentsVisible && (
                  <div className="mt-3 space-y-2.5 rounded-2xl border border-slate-200/70 bg-slate-50/90 p-3.5">
                    {post.comments.length === 0 ? (
                      <p className="m-0 text-xs text-slateGray">No comments yet — start the conversation!</p>
                    ) : (
                      post.comments.map((c) => (
                        <div key={c.comment_id} className="text-xs">
                          <button
                            type="button"
                            onClick={() => openUserProfile(c.user_id)}
                            className="font-bold text-slateNavy hover:text-vitalityTeal hover:underline"
                          >
                            {c.author_name}
                          </button>
                          <span className="ml-1.5 text-slateGray">{c.body}</span>
                        </div>
                      ))
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleAddComment(post.post_id);
                      }}
                      className="flex gap-2 pt-1"
                    >
                      <input
                        type="text"
                        value={commentDrafts[post.post_id] ?? ""}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({ ...prev, [post.post_id]: e.target.value }))
                        }
                        placeholder="Write a form critique or encouragement..."
                        className="min-h-[40px] flex-1 rounded-full border border-slate-200 bg-white px-3.5 text-xs text-slateNavy placeholder:text-slate-400 focus:border-vitalityTeal focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="min-h-[40px] rounded-full bg-brand-gradient px-4 text-xs font-bold text-white"
                      >
                        Post
                      </button>
                    </form>
                  </div>
                )}
              </GlassCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
