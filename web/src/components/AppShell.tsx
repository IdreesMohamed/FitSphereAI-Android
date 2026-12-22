"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Camera,
  Flame,
  Home,
  LogIn,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  Trophy,
  User,
  Users,
  X,
} from "lucide-react";
import { useAppState, type AppPage } from "@/lib/appState";
import { AuthPage } from "./pages/AuthPage";
import { HomePage } from "./pages/HomePage";
import { ProfilePage } from "./pages/ProfilePage";
import { LiveHudStudioPage } from "./pages/LiveHudStudioPage";
import { MessagesPage } from "./pages/MessagesPage";
import { PostsPage } from "./pages/PostsPage";
import { ChallengesPage } from "./pages/ChallengesPage";
import { LeaderboardPage } from "./pages/LeaderboardPage";
import { CommunityPage } from "./pages/CommunityPage";

const NAV_ITEMS: Array<{
  id: AppPage;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}> = [
  { id: "home", label: "Home", shortLabel: "Home", icon: Home },
  { id: "studio", label: "AI Studio", shortLabel: "Studio", icon: Camera, badge: "6" },
  { id: "posts", label: "Posts", shortLabel: "Posts", icon: Sparkles },
  { id: "challenges", label: "Challenges", shortLabel: "Goals", icon: Flame },
  { id: "leaderboard", label: "Leaderboard", shortLabel: "Rank", icon: Trophy },
  { id: "community", label: "Community", shortLabel: "Hubs", icon: Users },
  { id: "messages", label: "Messages", shortLabel: "Chat", icon: MessageSquare, badge: "1" },
  { id: "profile", label: "Profile", shortLabel: "Profile", icon: User },
  { id: "auth", label: "Login / Register", shortLabel: "Auth", icon: LogIn },
];

const MOBILE_PRIMARY_IDS: AppPage[] = ["home", "studio", "posts", "leaderboard"];

export function AppShell() {
  const { page, setPage, openUserProfile, bipa, user } = useAppState();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navigate = (p: AppPage) => {
    if (p === "profile") {
      openUserProfile(user.userId);
    } else {
      setPage(p);
    }
    setMobileMenuOpen(false);
  };

  return (
    <div className="fitsphere-bg min-h-screen text-slateNavy">
      {/* DESKTOP COLLAPSIBLE 240px FROSTED GLASS SIDEBAR (>= 1024px) */}
      <aside
        aria-label="Primary navigation"
        className={`glass-sidebar fixed inset-y-0 left-0 z-40 hidden flex-col justify-between transition-all duration-200 lg:flex ${
          collapsed ? "w-[78px] p-3" : "w-[240px] p-4"
        }`}
      >
        <div className="space-y-6 overflow-y-auto no-scrollbar">
          {/* Brand Header */}
          <div className={`flex items-center ${collapsed ? "justify-center" : "justify-between px-1"}`}>
            <button
              type="button"
              onClick={() => navigate("home")}
              className="flex items-center gap-2.5 text-left"
              title="FitSphere AI"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-white shadow-teal-glow">
                <Sparkles className="h-4 w-4" />
              </span>
              {!collapsed && (
                <div>
                  <div className="text-sm font-extrabold tracking-tight text-slateNavy">
                    FitSphere <span className="brand-gradient-text">AI</span>
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slateGray">
                    Wellness Glass
                  </div>
                </div>
              )}
            </button>

            {!collapsed && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-label="Collapse sidebar"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slateGray transition hover:bg-slate-100 hover:text-slateNavy"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )}
          </div>

          {collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl text-slateGray transition hover:bg-slate-100 hover:text-slateNavy"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}

          {/* 9-Page Nav List */}
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const active = page === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? item.label : undefined}
                  className={`flex min-h-[44px] w-full items-center rounded-xl text-xs font-semibold transition ${
                    collapsed ? "justify-center px-2" : "justify-between px-3"
                  } ${
                    active
                      ? "bg-brand-gradient text-white shadow-teal-glow"
                      : "text-slateGray hover:bg-slate-100/90 hover:text-slateNavy"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!collapsed && item.badge && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        active
                          ? "bg-white/25 text-white"
                          : "bg-azureWash text-azureDeep"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Status */}
        {!collapsed && (
          <div className="space-y-2 border-t border-slate-200/80 pt-3">
            <div className="flex items-center gap-2 rounded-xl bg-teal-50/80 px-3 py-2 text-[11px]">
              <span className={`h-2 w-2 shrink-0 rounded-full ${bipa.granted ? "bg-vitalityTeal" : "bg-formWarn"}`} />
              <div className="min-w-0">
                <div className="truncate font-bold text-slateNavy">
                  {bipa.granted ? "BIPA RAM Ephemeral" : "Consent Paused"}
                </div>
                <div className="truncate text-[10px] text-slateGray">
                  {user.name} · {user.tier}
                </div>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* MOBILE / TABLET TOP BAR (< 1024px) */}
      <header className="glass-card-strong sticky top-0 z-30 flex items-center justify-between border-x-0 border-t-0 px-4 py-3 lg:hidden">
        <button type="button" onClick={() => navigate("home")} className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-gradient text-white shadow-teal-glow">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="text-base font-extrabold tracking-tight text-slateNavy">
            FitSphere <span className="brand-gradient-text">AI</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigate("messages")}
          aria-label="Open messages"
          className="glass-subtle flex h-10 w-10 items-center justify-center rounded-full text-slateNavy"
        >
          <MessageSquare className="h-4 w-4" />
        </button>
      </header>

      {/* MAIN CONTENT AREA */}
      <main
        className={`px-4 py-5 pb-24 transition-all duration-200 sm:px-6 sm:py-7 lg:px-8 lg:pb-10 ${
          collapsed ? "lg:ml-[78px]" : "lg:ml-[240px]"
        }`}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={page}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
          >
            {page === "auth" && <AuthPage />}
            {page === "home" && <HomePage />}
            {page === "profile" && <ProfilePage />}
            {page === "studio" && <LiveHudStudioPage />}
            {page === "messages" && <MessagesPage />}
            {page === "posts" && <PostsPage />}
            {page === "challenges" && <ChallengesPage />}
            {page === "leaderboard" && <LeaderboardPage />}
            {page === "community" && <CommunityPage />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* MOBILE MORE SHEET (all 9 pages reachable with >=48px targets) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end bg-slate-900/30 p-3 backdrop-blur-sm lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: "spring", stiffness: 320, damping: 28 }}
              className="glass-card-strong w-full rounded-3xl p-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <span className="text-sm font-extrabold text-slateNavy">All Pages (9)</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slateNavy"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = page === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.id)}
                      className={`flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-2xl p-2 text-[11px] font-bold transition ${
                        active
                          ? "bg-brand-gradient text-white shadow-sm"
                          : "bg-slate-50 text-slateNavy"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      <span className="truncate">{item.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MOBILE BOTTOM FROSTED GLASS BAR (< 1024px) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="glass-bottom-bar fixed inset-x-0 bottom-0 z-40 px-2 py-1.5 lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 gap-1">
          {MOBILE_PRIMARY_IDS.map((id) => {
            const item = NAV_ITEMS.find((n) => n.id === id)!;
            const Icon = item.icon;
            const active = page === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigate(id)}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl text-[10px] font-bold transition ${
                  active ? "bg-teal-50 text-vitalityTeal" : "text-slateGray hover:text-slateNavy"
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open all pages menu"
            className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl text-[10px] font-bold transition ${
              !MOBILE_PRIMARY_IDS.includes(page)
                ? "bg-teal-50 text-vitalityTeal"
                : "text-slateGray hover:text-slateNavy"
            }`}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
