"use client";

import { useState, useEffect, useTransition, useCallback } from "react";
import { UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "../ThemeProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import dynamic from "next/dynamic";
import ExpenseChart from "@/components/ExpenseChart";

// Lazy-load onboarding modal to avoid SSR issues
const OnboardingModal = dynamic(() => import("../onboarding/OnboardingModal"), { ssr: false });

const CATEGORIES = ["Food & Dining", "Utilities", "Entertainment", "Travel", "Shopping"];
const CATEGORY_EMOJI = {
  "Food & Dining": "🍔",
  "Utilities": "⚡",
  "Entertainment": "🍿",
  "Travel": "🚗",
  "Shopping": "🛍️",
};

export default function DashboardClient({
  initialTransactions,
  currentBalance: initialBalance,
  needsOnboarding,
  userId,
}) {
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();
  const [, startTransition] = useTransition();

  // ── State ────────────────────────────────────────────────────────────────────
  const [transactions, setTransactions] = useState(initialTransactions);
  const [balance, setBalance] = useState(initialBalance ?? 0);
  const [showOnboarding, setShowOnboarding] = useState(needsOnboarding ?? false);
  const [realtimeStatus, setRealtimeStatus] = useState("connecting"); // connecting | live | error

  // Form states
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Food & Dining");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  // Filter & search
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");

  const [isSyncing, setIsSyncing] = useState(false);

  const syncDashboardData = useCallback(async (showLoading = true) => {
    if (showLoading) setIsSyncing(true);
    try {
      const res = await fetch("/api/dashboard/sync");
      if (res.ok) {
        const data = await res.json();
        setTransactions(data.transactions);
        setBalance(data.currentBalance);
      }
    } catch (err) {
      console.error("Failed to sync dashboard:", err);
    } finally {
      if (showLoading) setIsSyncing(false);
    }
  }, []);

  // Background polling every 5 seconds to keep the UI fresh
  useEffect(() => {
    const interval = setInterval(() => {
      syncDashboardData(false);
    }, 5000);
    return () => clearInterval(interval);
  }, [syncDashboardData]);

  // ── Supabase Realtime ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!userId) return;

    const supabase = getSupabaseBrowserClient();

    // Subscribe to transactions inserts for this user
    const channel = supabase
      .channel(`user-${userId}-updates`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "Transaction", // Prisma uses PascalCase table names by default
          filter: `userId=eq.${userId}`,
        },
        (payload) => {
          console.log("[Realtime] New transaction:", payload.new);
          const newTx = payload.new;
          setTransactions((prev) => [
            {
              id: newTx.id,
              title: newTx.merchant ?? newTx.senderOrReceiver ?? "Unnamed",
              amount: newTx.amount,
              type: newTx.type,
              category: newTx.category ?? "Uncategorized",
              date: newTx.timestamp,
            },
            ...prev,
          ]);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "User",
          filter: `id=eq.${userId}`,
        },
        (payload) => {
          console.log("[Realtime] Balance updated:", payload.new.currentBalance);
          if (payload.new?.currentBalance !== undefined) {
            setBalance(payload.new.currentBalance);
          }
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") setRealtimeStatus("live");
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") setRealtimeStatus("error");
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  // ── Manual Transaction Form ───────────────────────────────────────────────────
  const handleAddTransaction = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!title.trim() || !amount || parseFloat(amount) <= 0) {
      setFormError("Please enter a valid title and amount.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), amount, category, date }),
      });

      if (!res.ok) {
        const data = await res.json();
        setFormError(data.error || "Failed to add transaction.");
        return;
      }

      const { transaction } = await res.json();
      setTransactions((prev) => [
        {
          id: transaction.id,
          title: transaction.merchant,
          amount: transaction.amount,
          type: "DEBIT",
          category: transaction.category,
          date: transaction.timestamp,
        },
        ...prev,
      ]);

      // Update local balance for manual debit
      setBalance((prev) => prev - parseFloat(amount));

      setTitle("");
      setAmount("");
      setCategory("Food & Dining");
    } catch {
      setFormError("Network error. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTransaction = async (id) => {
    try {
      const res = await fetch(`/api/transactions/${id}`, { method: "DELETE" });
      if (res.ok) setTransactions((prev) => prev.filter((tx) => tx.id !== id));
    } catch {
      console.error("Failed to delete transaction");
    }
  };



  const handleOnboardingComplete = () => {
    setShowOnboarding(false);
    startTransition(() => router.refresh()); // Refresh server data
  };

  // ── Derived Values ────────────────────────────────────────────────────────────
  const totalSpent = transactions.filter((tx) => tx.type === "DEBIT" || !tx.type)
    .reduce((acc, tx) => acc + tx.amount, 0);

  const todayStr = new Date().toISOString().split("T")[0];
  const todaySpent = transactions
    .filter((tx) => (tx.type === "DEBIT" || !tx.type) && (tx.date || tx.timestamp || "").toString().startsWith(todayStr))
    .reduce((acc, tx) => acc + tx.amount, 0);

  const todayGained = transactions
    .filter((tx) => tx.type === "CREDIT" && (tx.date || tx.timestamp || "").toString().startsWith(todayStr))
    .reduce((acc, tx) => acc + tx.amount, 0);

  const filteredTransactions = transactions.filter((tx) => {
    const matchesSearch = (tx.title || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === "All" || tx.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const categoryTotals = CATEGORIES.reduce((acc, cat) => {
    acc[cat] = transactions.filter((tx) => tx.category === cat).reduce((sum, tx) => sum + tx.amount, 0);
    return acc;
  }, {});

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground font-sans selection:bg-emerald-500/30 selection:text-emerald-300 transition-colors duration-200">

      {/* Onboarding Modal — shown on first login */}
      {showOnboarding && <OnboardingModal onComplete={handleOnboardingComplete} />}

      {/* Top Header */}
      <header className="sticky top-0 z-50 border-b border-header-border bg-header-bg backdrop-blur-md transition-colors duration-200">
        <div className="flex items-center justify-between max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center gap-2.5">
            <img src="/logo1.svg" alt="LAXMI Logo" className="h-9 w-9 object-contain" />
            <Link href="/" className="text-xl font-extrabold tracking-wider text-foreground hover:opacity-90 transition-opacity uppercase">
              LAXMI
            </Link>
          </div>

          <div className="flex items-center gap-4">
            {/* Splitwise Navigation link */}
            <Link
              href="/splitwise"
              className="inline-flex items-center justify-center px-3.5 py-2 text-xs font-bold text-emerald-500 bg-emerald-550/10 border border-emerald-500/20 hover:bg-emerald-500/20 rounded-xl transition-all cursor-pointer shadow-sm h-9"
            >
              Splitwise
            </Link>

            {/* Sync Transactions Button */}
            <button
              onClick={() => syncDashboardData(true)}
              disabled={isSyncing}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-500/50 text-zinc-950 rounded-xl transition-all cursor-pointer shadow-sm select-none h-9"
            >
              <svg
                className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                <path d="M16 16h5v5" />
              </svg>
              {isSyncing ? "Syncing..." : "Sync Transactions"}
            </button>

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

            <span className="hidden sm:inline text-sm text-muted-foreground font-medium">Expense Dashboard</span>
            <UserButton appearance={{ elements: { avatarBox: "h-9 w-9 border border-border" } }} />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-grow max-w-7xl w-full mx-auto px-6 py-8">

        {/* ── Hero split: left = stat cards, right = chart ── fills ~50vh */}
        <div
          className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8 items-stretch"
          style={{ minHeight: "calc(50vh - 4rem)" }}
        >
          {/* Left column: two stat cards stacked */}
          <div className="flex flex-col gap-4 h-full">

            {/* Current Balance */}
            <div className="flex-1 rounded-2xl border border-card-border bg-card-bg backdrop-blur-md p-6 shadow-sm transition-colors duration-200 flex flex-col justify-center">
              <span className="text-xs text-muted-foreground font-bold uppercase tracking-wider block mb-3">Current Balance</span>
              <h3 className={`text-3xl font-extrabold tracking-tight ${balance >= 0 ? "text-emerald-500" : "text-rose-500"}`}>
                ₹{Math.abs(balance).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </h3>
              <p className="text-xs text-muted-foreground mt-2 flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full ${realtimeStatus === "live" ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground"}`} />
                Auto-syncing from Gmail
              </p>
            </div>

            {/* Split Row: Spent & Gained Today */}
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4">

              {/* Total Spent Today */}
              <div className="rounded-2xl border border-card-border bg-card-bg backdrop-blur-md p-6 shadow-sm transition-colors duration-200 flex flex-col justify-center hover:border-rose-500/20">
                <span className="text-xs text-muted-foreground font-bold uppercase tracking-wider block mb-3">Total Spent Today</span>
                <h3 className="text-3xl font-extrabold text-rose-500 tracking-tight">
                  ₹{todaySpent.toLocaleString("en-IN", { minimumFractionDigits: 0 })}
                </h3>
                <p className="text-xs text-muted-foreground mt-2">
                  Auto-tracked
                </p>
              </div>

              {/* Total Gained Today */}
              <div className="rounded-2xl border border-card-border bg-card-bg backdrop-blur-md p-6 shadow-sm transition-colors duration-200 flex flex-col justify-center hover:border-emerald-500/20">
                <span className="text-xs text-muted-foreground font-bold uppercase tracking-wider block mb-3">Total Gained Today</span>
                <h3 className="text-3xl font-extrabold text-emerald-500 tracking-tight">
                  ₹{todayGained.toLocaleString("en-IN", { minimumFractionDigits: 0 })}
                </h3>
                <p className="text-xs text-muted-foreground mt-2">
                  Auto-tracked
                </p>
              </div>

            </div>

          </div>

          {/* Right column: chart fills full height */}
          <div className="h-full">
            <ExpenseChart transactions={transactions} className="h-full" />
          </div>

        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

          {/* Left Column: Form + Category Stats */}
          <div className="flex flex-col gap-8 lg:col-span-1">

            {/* Add Expense Form */}
            <div className="rounded-2xl border border-card-border bg-card-bg p-6 shadow-sm transition-colors duration-200">
              <h3 className="text-lg font-bold text-foreground mb-4">Add Expense Manually</h3>
              {formError && <p className="text-xs text-rose-500 mb-3 font-medium">{formError}</p>}
              <form onSubmit={handleAddTransaction} className="flex flex-col gap-4">
                <div>
                  <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">Expense Title</label>
                  <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Electricity Bill" className="w-full px-4 py-2.5 bg-background border border-border rounded-xl text-foreground placeholder-muted-foreground focus:outline-none focus:border-emerald-500 transition-colors" required />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">Amount (₹)</label>
                    <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 500" className="w-full px-4 py-2.5 bg-background border border-border rounded-xl text-foreground placeholder-muted-foreground focus:outline-none focus:border-emerald-500 transition-colors" required />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">Category</label>
                    <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-4 py-2.5 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:border-emerald-500 transition-colors">
                      {CATEGORIES.map((cat) => <option key={cat} value={cat} className="text-foreground bg-background">{cat}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">Date</label>
                  <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-4 py-2.5 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:border-emerald-500 transition-colors" />
                </div>
                <button type="submit" disabled={isSubmitting} className="w-full py-3 text-sm font-semibold text-zinc-950 bg-gradient-to-r from-emerald-400 to-teal-400 rounded-xl hover:from-emerald-300 hover:to-teal-300 hover:scale-[1.01] shadow-lg shadow-emerald-500/10 transition-all duration-200 cursor-pointer mt-2 disabled:opacity-60 disabled:cursor-not-allowed">
                  {isSubmitting ? "Adding..." : "Add Transaction"}
                </button>
              </form>
            </div>

            {/* Category Breakdown */}
            <div className="rounded-2xl border border-card-border bg-card-bg p-6 shadow-sm transition-colors duration-200">
              <h3 className="text-lg font-bold text-foreground mb-4">Category Spend</h3>
              <div className="flex flex-col gap-4">
                {CATEGORIES.map((cat) => {
                  const catTotal = categoryTotals[cat];
                  const catPercent = totalSpent > 0 ? Math.min((catTotal / totalSpent) * 100, 100) : 0;
                  return (
                    <div key={cat} className="flex flex-col gap-1.5">
                      <div className="flex justify-between text-sm font-medium">
                        <span className="text-muted-foreground">{cat}</span>
                        <span className="text-foreground font-semibold">₹{catTotal.toLocaleString()}</span>
                      </div>
                      <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden">
                        <div className="bg-gradient-to-r from-emerald-500/80 to-teal-400/80 h-1.5 rounded-full" style={{ width: `${catPercent}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>

          {/* Right Column: Transaction List */}
          <div className="lg:col-span-2 flex flex-col gap-6">

            {/* Search & Filter */}
            <div className="rounded-2xl border border-card-border bg-card-bg p-5 flex flex-col sm:flex-row gap-4 items-center justify-between shadow-sm transition-colors duration-200">
              <div className="relative w-full sm:max-w-xs">
                <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search transactions..." className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-xl text-sm text-foreground placeholder-muted-foreground focus:outline-none focus:border-emerald-500 transition-colors" />
                <svg className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <span className="text-xs text-muted-foreground font-bold uppercase tracking-wider whitespace-nowrap">Filter:</span>
                <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} className="w-full sm:w-44 px-3 py-2 bg-background border border-border rounded-xl text-xs text-foreground focus:outline-none focus:border-emerald-500 transition-colors">
                  <option value="All">All Categories</option>
                  {CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                </select>
              </div>
            </div>

            {/* Transaction List */}
            <div className="rounded-2xl border border-card-border bg-card-bg p-6 flex-grow flex flex-col shadow-sm transition-colors duration-200">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-foreground">Transactions</h3>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">{transactions.length} total</span>
                  {realtimeStatus === "live" && (
                    <span className="text-xs text-emerald-500 font-semibold flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Live
                    </span>
                  )}
                </div>
              </div>

              {filteredTransactions.length === 0 ? (
                <div className="flex-grow flex flex-col items-center justify-center py-16 text-center">
                  <svg className="w-12 h-12 mb-3 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                  <p className="text-sm font-medium text-muted-foreground">
                    {transactions.length === 0 ? "No transactions yet" : "No transactions match your filter"}
                  </p>
                  <p className="text-xs mt-1 text-muted-foreground">
                    {transactions.length === 0 ? "Gmail auto-tracking is active — transactions will appear here automatically" : "Try a different search or category filter"}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-3 overflow-y-auto max-h-[500px] pr-1">
                  {filteredTransactions.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between text-sm p-4 border border-card-border bg-trans-bg-1 rounded-xl hover:border-border hover:bg-trans-bg-2 transition-all duration-150 group shadow-sm"
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center border border-border text-base shadow-sm">
                          {CATEGORY_EMOJI[tx.category] || "💳"}
                        </div>
                        <div>
                          <p className="font-semibold text-foreground">{tx.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {tx.category} • {new Date(tx.date || tx.timestamp).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" })}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className={`font-bold ${tx.type === "CREDIT" ? "text-emerald-500" : "text-foreground"}`}>
                          {tx.type === "CREDIT" ? "+" : "-"}₹{tx.amount.toLocaleString()}
                        </span>
                        <button
                          onClick={() => handleDeleteTransaction(tx.id)}
                          className="p-1.5 rounded-lg border border-border bg-background text-muted-foreground hover:text-rose-500 hover:border-rose-300 hover:bg-rose-500/10 transition-all cursor-pointer md:opacity-0 group-hover:opacity-100 focus:opacity-100"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
        </div>
      </main>
    </div>
  );
}
