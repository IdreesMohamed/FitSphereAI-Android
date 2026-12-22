"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bot,
  Check,
  CheckCheck,
  Clock,
  Loader2,
  Send,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import { useAppState } from "@/lib/appState";
import {
  platformApi,
  resolveMediaUrl,
  type ApiMessagesOverview,
  type ApiProfile,
  type ApiThread,
} from "@/lib/api";
import { FormScoreRing, GlassCard, PrimaryGlowButton } from "../shared/MotionPrimitives";

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function MessagesPage() {
  const {
    user,
    launchStudioWith,
    openUserProfile,
    pendingMessageRecipientId,
    clearPendingMessageRecipient,
  } = useAppState();

  const [tab, setTab] = useState<"chats" | "requests" | "new">("chats");
  const [overview, setOverview] = useState<ApiMessagesOverview>({
    accepted_threads: [],
    incoming_requests: [],
    outgoing_requests: [],
  });
  const [directory, setDirectory] = useState<ApiProfile[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [requestRecipientId, setRequestRecipientId] = useState<string>("");
  const [requestIntro, setRequestIntro] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ov, profs] = await Promise.all([
        platformApi.getMessagesOverview(user.userId),
        platformApi.listProfiles(),
      ]);
      setOverview(ov);
      setDirectory(profs.filter((p) => p.user_id !== user.userId && p.user_id !== "u-ai"));
      setActiveThreadId((prev) => prev || ov.accepted_threads[0]?.thread_id || null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load messages.");
    } finally {
      setLoading(false);
    }
  }, [user.userId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Auto-open Message Request composer when routed from another user's Profile
  useEffect(() => {
    if (!pendingMessageRecipientId) return;
    const existing = overview.accepted_threads.find(
      (t) => t.other_user.user_id === pendingMessageRecipientId
    );
    if (existing) {
      setTab("chats");
      setActiveThreadId(existing.thread_id);
    } else {
      setTab("new");
      setRequestRecipientId(pendingMessageRecipientId);
    }
    clearPendingMessageRecipient();
  }, [pendingMessageRecipientId, overview.accepted_threads, clearPendingMessageRecipient]);

  const activeThread: ApiThread | undefined =
    overview.accepted_threads.find((t) => t.thread_id === activeThreadId) ??
    overview.accepted_threads[0];

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !draft.trim()) return;
    setSending(true);
    setErrorMsg(null);
    try {
      const updated = await platformApi.sendThreadMessage(activeThread.thread_id, user.userId, draft.trim());
      setOverview((prev) => ({
        ...prev,
        accepted_threads: prev.accepted_threads.map((t) =>
          t.thread_id === updated.thread_id ? updated : t
        ),
      }));
      setDraft("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  const handleSendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestRecipientId || !requestIntro.trim()) return;
    setSending(true);
    setErrorMsg(null);
    try {
      const res = await platformApi.sendMessageRequest(user.userId, requestRecipientId, requestIntro.trim());
      await loadData();
      setRequestIntro("");
      if (res.status === "ACCEPTED") {
        setTab("chats");
        setActiveThreadId(res.thread_id);
        flash("Conversation opened!");
      } else {
        setTab("requests");
        flash("Message request sent! Waiting for acceptance.");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not send request.");
    } finally {
      setSending(false);
    }
  };

  const handleRespond = async (threadId: string, action: "accept" | "reject") => {
    setErrorMsg(null);
    try {
      const res = await platformApi.respondMessageRequest(threadId, user.userId, action);
      await loadData();
      if (action === "accept") {
        setTab("chats");
        setActiveThreadId(res.thread_id);
        flash("Request accepted! You can now chat normally.");
      } else {
        flash("Message request declined.");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not process request.");
    }
  };

  const incomingCount = overview.incoming_requests.length;

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-vitalityTeal">
            Direct, Requests &amp; AI Coach Messaging
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slateNavy sm:text-3xl">
            Messages
          </h1>
        </div>

        <div className="glass-subtle inline-flex rounded-full p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "chats"}
            onClick={() => setTab("chats")}
            className={`min-h-[38px] rounded-full px-4 text-xs font-bold transition ${
              tab === "chats" ? "bg-brand-gradient text-white shadow-sm" : "text-slateGray"
            }`}
          >
            Chats ({overview.accepted_threads.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "requests"}
            onClick={() => setTab("requests")}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-bold transition ${
              tab === "requests" ? "bg-brand-gradient text-white shadow-sm" : "text-slateGray"
            }`}
          >
            <span>Requests</span>
            {incomingCount > 0 && (
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${tab === "requests" ? "bg-white/25 text-white" : "bg-formWarn/15 text-formWarn"}`}>
                {incomingCount}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "new"}
            onClick={() => setTab("new")}
            className={`inline-flex min-h-[38px] items-center gap-1 rounded-full px-4 text-xs font-bold transition ${
              tab === "new" ? "bg-brand-gradient text-white shadow-sm" : "text-slateGray"
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            Invite
          </button>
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

      {loading ? (
        <GlassCard className="flex items-center justify-center py-16 text-sm text-slateGray">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-vitalityTeal" />
          Loading inbox...
        </GlassCard>
      ) : tab === "requests" ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Incoming Pending Requests */}
          <GlassCard strong className="space-y-4 p-6">
            <div>
              <h2 className="text-base font-bold text-slateNavy">Incoming Message Requests</h2>
              <p className="text-xs text-slateGray">Accept to open a normal conversation, or decline politely.</p>
            </div>
            {overview.incoming_requests.length === 0 ? (
              <p className="text-xs text-slateGray">No pending incoming requests.</p>
            ) : (
              <div className="space-y-3">
                {overview.incoming_requests.map((req) => (
                  <div key={req.thread_id} className="glass-subtle space-y-3 rounded-2xl p-4">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openUserProfile(req.other_user.user_id)}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-azureWash text-xs font-extrabold text-azureDeep"
                      >
                        {initialsOf(req.other_user.name)}
                      </button>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => openUserProfile(req.other_user.user_id)}
                          className="text-sm font-bold text-slateNavy hover:underline"
                        >
                          {req.other_user.name}
                        </button>
                        <div className="text-xs text-slateGray">{req.other_user.handle}</div>
                      </div>
                    </div>
                    <p className="m-0 rounded-xl bg-white p-3 text-xs leading-relaxed text-slateNavy">
                      &ldquo;{req.intro_text}&rdquo;
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleRespond(req.thread_id, "accept")}
                        className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full bg-brand-gradient text-xs font-bold text-white shadow-teal-glow"
                      >
                        <Check className="h-4 w-4" /> Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRespond(req.thread_id, "reject")}
                        className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full border border-red-200 bg-red-50 text-xs font-bold text-formError hover:bg-red-100"
                      >
                        <X className="h-4 w-4" /> Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>

          {/* Outgoing Pending Requests */}
          <GlassCard className="space-y-4 p-6">
            <div>
              <h2 className="text-base font-bold text-slateNavy">Sent Requests (Pending)</h2>
              <p className="text-xs text-slateGray">Conversations unlock once the recipient accepts.</p>
            </div>
            {overview.outgoing_requests.length === 0 ? (
              <p className="text-xs text-slateGray">No outgoing requests awaiting reply.</p>
            ) : (
              <div className="space-y-3">
                {overview.outgoing_requests.map((req) => (
                  <div key={req.thread_id} className="glass-subtle rounded-2xl p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slateNavy">{req.other_user.name}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-formWarn">
                        <Clock className="h-3 w-3" /> Pending
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slateGray">&ldquo;{req.intro_text}&rdquo;</p>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>
        </div>
      ) : tab === "new" ? (
        <GlassCard strong className="mx-auto max-w-xl p-6">
          <h2 className="text-base font-bold text-slateNavy">Send First-Time Message Request</h2>
          <p className="mt-0.5 text-xs text-slateGray">
            For privacy, first-time messages arrive as a request the athlete can accept or decline.
          </p>

          <form onSubmit={handleSendRequest} className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-slateNavy">Select Athlete</label>
              <select
                required
                value={requestRecipientId}
                onChange={(e) => setRequestRecipientId(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slateNavy"
              >
                <option value="">Choose a FitSphere athlete...</option>
                {directory.map((p) => (
                  <option key={p.user_id} value={p.user_id}>
                    {p.name} ({p.handle}) — {p.guild}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slateNavy">Intro Message</label>
              <textarea
                required
                rows={3}
                value={requestIntro}
                onChange={(e) => setRequestIntro(e.target.value)}
                placeholder="Introduce yourself or share a workout question..."
                className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-slateNavy"
              />
            </div>

            <PrimaryGlowButton type="submit" disabled={sending || !requestRecipientId || !requestIntro.trim()} className="w-full">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              Send Message Request
            </PrimaryGlowButton>
          </form>
        </GlassCard>
      ) : (
        <GlassCard strong className="grid min-h-[540px] grid-cols-1 overflow-hidden md:grid-cols-12">
          {/* Accepted Threads List */}
          <div className="border-b border-slate-200/80 bg-slate-50/60 p-3 md:col-span-4 md:border-b-0 md:border-r">
            <div className="mb-2 px-2 text-[11px] font-bold uppercase tracking-wider text-slateGray">
              Accepted Conversations
            </div>
            <div className="space-y-1.5">
              {overview.accepted_threads.map((t) => {
                const selected = activeThread?.thread_id === t.thread_id;
                const avatar = resolveMediaUrl(t.other_user.avatar_url);
                return (
                  <button
                    key={t.thread_id}
                    type="button"
                    onClick={() => setActiveThreadId(t.thread_id)}
                    className={`flex min-h-[64px] w-full items-center gap-3 rounded-2xl p-3 text-left transition ${
                      selected ? "bg-white shadow-sm ring-1 ring-vitalityTeal/30" : "hover:bg-white/70"
                    }`}
                  >
                    {t.is_ai_coach ? (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-sm">
                        <Bot className="h-5 w-5" />
                      </div>
                    ) : avatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={avatar} alt={t.other_user.name} className="h-11 w-11 shrink-0 rounded-2xl object-cover" />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-azureWash text-xs font-extrabold text-azureDeep">
                        {initialsOf(t.other_user.name)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-slateNavy">{t.other_user.name}</div>
                      <div className="truncate text-xs text-slateGray">
                        {t.messages[t.messages.length - 1]?.body || t.other_user.handle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Chat */}
          <div className="flex flex-col md:col-span-8">
            {activeThread ? (
              <>
                <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-3.5">
                  <button
                    type="button"
                    onClick={() => !activeThread.is_ai_coach && openUserProfile(activeThread.other_user.user_id)}
                    className="flex items-center gap-3 text-left"
                  >
                    <div className={`flex h-10 w-10 items-center justify-center rounded-xl text-xs font-bold ${activeThread.is_ai_coach ? "bg-brand-gradient text-white" : "bg-azureWash text-azureDeep"}`}>
                      {activeThread.is_ai_coach ? <Sparkles className="h-4 w-4" /> : initialsOf(activeThread.other_user.name)}
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slateNavy">{activeThread.other_user.name}</div>
                      <div className="text-[11px] font-medium text-vitalityTeal">
                        {activeThread.is_ai_coach ? "AI Fitness Advisor • Always Online" : "Accepted Conversation"}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => launchStudioWith("squats", "practice")}
                    className="rounded-full bg-azureWash px-3.5 py-2 text-xs font-bold text-azureDeep hover:bg-sky-200/70"
                  >
                    Open Studio
                  </button>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto p-5">
                  {activeThread.messages.map((m) => {
                    const isMe = m.sender_id === user.userId;
                    return (
                      <div key={m.message_id} className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                            isMe
                              ? "bg-brand-gradient text-white shadow-sm"
                              : "border border-slate-200/80 bg-white text-slateNavy shadow-sm"
                          }`}
                        >
                          <p className="m-0">{m.body}</p>
                          {m.card && (
                            <div className="mt-3 flex items-center gap-4 rounded-2xl border border-teal-100 bg-slate-50/90 p-3 text-slateNavy">
                              <FormScoreRing score={m.card.score} size={64} strokeWidth={6} label="Score" sublabel="%" palette="tealAzure" />
                              <div className="min-w-0">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-vitalityTeal">{m.card.title}</div>
                                <div className="text-xs font-extrabold">{m.card.exercise}</div>
                                <div className="tabular-nums text-[11px] font-semibold text-azureSky">{m.card.reps}</div>
                                <div className="text-[10px] text-slateGray">{m.card.note}</div>
                              </div>
                            </div>
                          )}
                        </div>
                        <span className="mt-1 inline-flex items-center gap-1 px-1 text-[10px] text-slateGray">
                          {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          {isMe && <CheckCheck className="h-3 w-3 text-vitalityTeal" />}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <form onSubmit={handleSendChat} className="flex items-center gap-2.5 border-t border-slate-200/80 bg-white/70 p-3.5">
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={activeThread.is_ai_coach ? "Ask your AI Coach for advice..." : "Type a message..."}
                    className="min-h-[48px] flex-1 rounded-full border border-slate-200 bg-white px-4 text-sm text-slateNavy placeholder:text-slate-400 focus:border-vitalityTeal focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    aria-label="Send message"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-white shadow-teal-glow disabled:opacity-45"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center p-8 text-sm text-slateGray">
                Select a conversation or accept a message request to begin.
              </div>
            )}
          </div>
        </GlassCard>
      )}
    </div>
  );
}
