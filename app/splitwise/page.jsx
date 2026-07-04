"use client";

import { useState, useEffect, useRef } from "react";
import { UserButton, useUser } from "@clerk/nextjs";
import Link from "next/link";
import { useTheme } from "../ThemeProvider";
import { Bell, Plus, Users, Calendar, ArrowRight, X, Check } from "lucide-react";

const CATEGORIES = ["Trip", "Home", "Couple", "Other"];
const CATEGORY_ICONS = {
  Trip: "✈️",
  Home: "🏠",
  Couple: "❤️",
  Other: "📦",
};

export default function SplitwisePage() {
  const { theme, toggleTheme } = useTheme();
  const { user } = useUser();

  const [groups, setGroups] = useState([]);
  const [invites, setInvites] = useState([]);
  const [loading, setLoading] = useState(true);

  // Group Create Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [category, setCategory] = useState("Other");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [createError, setCreateError] = useState("");
  const [creating, setCreating] = useState(false);

  // Join Group Modal
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const [joinError, setJoinError] = useState("");
  const [joining, setJoining] = useState(false);

  // Notifications Bell dropdown
  const [showNotifications, setShowNotifications] = useState(false);
  const notificationRef = useRef(null);

  // Click outside to close notifications
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (notificationRef.current && !notificationRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
    };

    if (showNotifications) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showNotifications]);

  const fetchData = async () => {
    try {
      const [groupsRes, invitesRes] = await Promise.all([
        fetch("/api/splitwise/groups"),
        fetch("/api/splitwise/invites"),
      ]);

      if (groupsRes.ok) {
        const data = await groupsRes.json();
        setGroups(data.groups || []);
      }
      if (invitesRes.ok) {
        const data = await invitesRes.json();
        setInvites(data.invites || []);
      }
    } catch (err) {
      console.error("Error fetching splitwise data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    setCreateError("");
    if (!groupName.trim()) {
      setCreateError("Group name is required.");
      return;
    }
    if (category === "Trip" && (!startDate || !endDate)) {
      setCreateError("Trip category requires start and end dates.");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/splitwise/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: groupName.trim(), category, startDate, endDate }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        setCreateError(errorData.error || "Failed to create group.");
        return;
      }

      setGroupName("");
      setCategory("Other");
      setStartDate("");
      setEndDate("");
      setShowCreateModal(false);
      fetchData();
    } catch {
      setCreateError("Network error. Please try again.");
    } finally {
      setCreating(false);
    }
  };

  const handleJoinGroup = async (e) => {
    e.preventDefault();
    setJoinError("");
    if (!inviteCode.trim()) {
      setJoinError("Invite code is required.");
      return;
    }

    setJoining(true);
    try {
      const res = await fetch("/api/splitwise/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode: inviteCode.trim().toUpperCase() }),
      });

      const data = await res.json();
      if (!res.ok) {
        setJoinError(data.error || "Failed to join group.");
        return;
      }

      setInviteCode("");
      setShowJoinModal(false);
      fetchData();
    } catch {
      setJoinError("Network error. Please try again.");
    } finally {
      setJoining(false);
    }
  };

  const handleInviteAction = async (groupId, action) => {
    try {
      const res = await fetch("/api/splitwise/invites", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupId, action }),
      });
      if (res.ok) {
        fetchData();
      }
    } catch (err) {
      console.error("Invite action failed:", err);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground font-sans selection:bg-emerald-500/30 selection:text-emerald-300 transition-colors duration-200">
      
      {/* Navigation Header */}
      <header className="sticky top-0 z-50 border-b border-header-border bg-header-bg backdrop-blur-md transition-colors duration-200">
        <div className="flex items-center justify-between max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center gap-2.5">
            <img src="/logo1.svg" alt="LAXMI Logo" className="h-9 w-9 object-contain" />
            <Link href="/dashboard" className="text-xl font-extrabold tracking-wider text-foreground hover:opacity-90 transition-opacity uppercase">
              LAXMI
            </Link>
          </div>

          <div className="flex items-center gap-4">
            {/* Notification Bell */}
            <div className="relative" ref={notificationRef}>
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="p-2 rounded-xl border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground transition-all cursor-pointer shadow-sm relative"
                aria-label="Invitations notifications"
              >
                <Bell className="w-4 h-4" />
                {invites.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4.5 h-4.5 rounded-full bg-rose-500 text-zinc-950 text-[10px] font-bold flex items-center justify-center animate-pulse">
                    {invites.length}
                  </span>
                )}
              </button>

              {/* Notification Dropdown */}
              {showNotifications && (
                <div className="absolute right-0 mt-2.5 w-80 rounded-2xl border border-card-border bg-zinc-50 dark:bg-zinc-950 p-4 shadow-2xl z-50 animate-fade-in text-sm max-h-96 overflow-y-auto">
                  <h4 className="font-bold text-foreground mb-3 flex items-center justify-between">
                    <span>Group Invitations</span>
                    <span className="text-xs font-normal text-muted-foreground">{invites.length} pending</span>
                  </h4>
                  {invites.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-4">No pending invitations.</p>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {invites.map((inv) => (
                        <div key={inv.id} className="p-3 border border-card-border bg-trans-bg-1 rounded-xl flex flex-col gap-2.5">
                          <div>
                            <p className="font-semibold text-foreground">{inv.name}</p>
                            <p className="text-xs text-muted-foreground">Category: {inv.category}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleInviteAction(inv.id, "ACCEPT")}
                              className="flex-1 py-1.5 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-colors"
                            >
                              <Check className="w-3 h-3" /> Accept
                            </button>
                            <button
                              onClick={() => handleInviteAction(inv.id, "REJECT")}
                              className="flex-1 py-1.5 text-xs font-bold bg-muted hover:bg-rose-550/10 text-muted-foreground hover:text-rose-550 rounded-lg flex items-center justify-center gap-1 cursor-pointer border border-border transition-all"
                            >
                              <X className="w-3 h-3" /> Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Go back to Personal Dashboard */}
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center px-3.5 py-2 text-xs font-bold text-muted-foreground hover:text-foreground bg-muted rounded-xl transition-all shadow-sm h-9"
            >
              Personal Dashboard
            </Link>

            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground transition-all cursor-pointer shadow-sm"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m12.728 0l-.707-.707M6.343 6.343l-.707-.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                </svg>
              )}
            </button>

            <UserButton appearance={{ elements: { avatarBox: "h-9 w-9 border border-border" } }} />
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-grow max-w-7xl w-full mx-auto px-6 py-8 flex flex-col">
        
        {/* Top Header Row with Actions */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-foreground">Splitwise Groups</h1>
            <p className="text-sm text-muted-foreground mt-0.5">Split bills, manage trips, and track shared balances with friends.</p>
          </div>
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              onClick={() => setShowJoinModal(true)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center px-4 py-2.5 text-sm font-semibold text-foreground bg-card border border-border rounded-xl hover:bg-muted transition-all shadow-sm cursor-pointer"
            >
              Join Group
            </button>
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-bold text-zinc-950 bg-gradient-to-r from-emerald-400 to-teal-400 rounded-xl hover:from-emerald-300 hover:to-teal-300 transition-all shadow-lg shadow-emerald-500/10 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Create Group
            </button>
          </div>
        </div>

        {/* Loading Spinner */}
        {loading ? (
          <div className="flex-grow flex items-center justify-center py-24">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500" />
          </div>
        ) : groups.length === 0 ? (
          <div className="flex-grow flex flex-col items-center justify-center py-20 text-center border border-dashed border-card-border rounded-2xl bg-card-bg">
            <Users className="w-12 h-12 mb-3 text-muted-foreground opacity-60" />
            <p className="text-sm font-semibold text-muted-foreground">No groups yet</p>
            <p className="text-xs mt-1 text-muted-foreground max-w-sm">Create a group for trips, bills, or housemates, or enter a group invite code to join an existing group.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {groups.map((group) => (
              <Link
                key={group.id}
                href={`/splitwise/${group.id}`}
                className="group p-6 border border-card-border bg-card-bg backdrop-blur-md rounded-2xl shadow-sm hover:border-emerald-500/30 hover:bg-muted/10 transition-all duration-200 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-2xl" role="img" aria-label={group.category}>
                      {CATEGORY_ICONS[group.category] || "📦"}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full border border-border text-[10px] uppercase font-bold tracking-wider text-muted-foreground bg-muted">
                      {group.category}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-foreground group-hover:text-primary transition-colors">{group.name}</h3>
                  {group.startDate && group.endDate && (
                    <p className="text-xs text-muted-foreground mt-2 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                      {new Date(group.startDate).toLocaleDateString("en-IN", { month: "short", day: "numeric" })} - {new Date(group.endDate).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" })}
                    </p>
                  )}
                </div>
                <div className="border-t border-card-border pt-4 mt-5 flex items-center justify-between text-xs text-muted-foreground">
                  <span className="flex items-center gap-1 font-medium">
                    <Users className="w-3.5 h-3.5" /> {group.members?.length || 1} members
                  </span>
                  <span className="text-primary font-semibold flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                    View Board <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}

      </main>

      {/* CREATE GROUP MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-zinc-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-card-bg border border-card-border rounded-2xl w-full max-w-md p-6 relative shadow-2xl flex flex-col gap-4">
            <button
              onClick={() => { setShowCreateModal(false); setCreateError(""); }}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-bold text-foreground">Create New Group</h3>
            {createError && <p className="text-xs text-rose-500 font-medium">{createError}</p>}
            <form onSubmit={handleCreateGroup} className="flex flex-col gap-4">
              <div>
                <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">Group Name</label>
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="e.g. Summer Euro Trip"
                  className="w-full px-4 py-2.5 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:border-emerald-500 transition-colors"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-4 py-2.5 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:border-emerald-500 transition-colors"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              {category === "Trip" && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">Start Date</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-4 py-2.5 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:border-emerald-500 transition-colors"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">End Date</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-4 py-2.5 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:border-emerald-500 transition-colors"
                      required
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={creating}
                className="w-full py-3 mt-2 text-sm font-bold text-zinc-950 bg-gradient-to-r from-emerald-400 to-teal-400 rounded-xl hover:from-emerald-300 hover:to-teal-300 transition-all cursor-pointer shadow-lg disabled:opacity-60"
              >
                {creating ? "Creating..." : "Create Group"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* JOIN GROUP MODAL */}
      {showJoinModal && (
        <div className="fixed inset-0 bg-zinc-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-card-bg border border-card-border rounded-2xl w-full max-w-md p-6 relative shadow-2xl flex flex-col gap-4">
            <button
              onClick={() => { setShowJoinModal(false); setJoinError(""); }}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-bold text-foreground">Join Group</h3>
            <p className="text-xs text-muted-foreground">Enter the 8-character group invite code to join immediately.</p>
            {joinError && <p className="text-xs text-rose-500 font-medium">{joinError}</p>}
            <form onSubmit={handleJoinGroup} className="flex flex-col gap-4">
              <div>
                <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">Invite Code</label>
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="e.g. A8B9C10D"
                  className="w-full px-4 py-2.5 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:border-emerald-500 transition-colors uppercase"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={joining}
                className="w-full py-3 mt-2 text-sm font-bold text-zinc-950 bg-gradient-to-r from-emerald-400 to-teal-400 rounded-xl hover:from-emerald-300 hover:to-teal-300 transition-all cursor-pointer shadow-lg disabled:opacity-60"
              >
                {joining ? "Joining..." : "Join Group"}
              </button>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
