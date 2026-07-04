"use client";

import { useState, useEffect, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { UserButton, useUser } from "@clerk/nextjs";
import Link from "next/link";
import { useTheme } from "../../ThemeProvider";
import { 
  ArrowLeft, Users, Calendar, Plus, CreditCard, DollarSign,
  UserCheck, Copy, Check, Info, AlertTriangle, LogIn, ChevronRight, X, LogOut
} from "lucide-react";

export default function GroupBoardPage() {
  const { theme, toggleTheme } = useTheme();
  const { groupId } = useParams();
  const { user } = useUser();
  const router = useRouter();

  // Data State
  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [balances, setBalances] = useState([]);
  const [debts, setDebts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Tab State
  const [activeTab, setActiveTab] = useState("expenses"); // expenses | balances

  // Modal: Add Expense
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expenseDesc, setExpenseDesc] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [paidById, setPaidById] = useState("");
  const [splitMethod, setSplitMethod] = useState("ALL"); // ALL | SELECTED
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [expenseError, setExpenseError] = useState("");
  const [submittingExpense, setSubmittingExpense] = useState(false);

  // Modal: Settle Up
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [settlePayerId, setSettlePayerId] = useState("");
  const [settlePayeeId, setSettlePayeeId] = useState("");
  const [settleAmount, setSettleAmount] = useState("");
  const [settleError, setSettleError] = useState("");
  const [submittingSettle, setSubmittingSettle] = useState(false);

  // Panel: Invite Member
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteResult, setInviteResult] = useState(null); // { userExists: bool, inviteCode: string, message: string }
  const [inviteError, setInviteError] = useState("");
  const [inviting, setInviting] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Leave Group
  const [isLeaving, setIsLeaving] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);

  const fetchGroupDetails = async () => {
    try {
      const res = await fetch(`/api/splitwise/groups/${groupId}`);
      if (!res.ok) {
        if (res.status === 403) {
          router.replace("/splitwise");
        }
        return;
      }
      const data = await res.json();
      setGroup(data.group);
      setExpenses(data.expenses || []);
      setSettlements(data.settlements || []);
      setBalances(data.balances || []);
      setDebts(data.debts || []);

      // Defaults paidBy to current user
      if (user && data.group?.members) {
        const currentMember = data.group.members.find(m => m.userId === user.id);
        if (currentMember) {
          setPaidById(user.id);
          setSettlePayerId(user.id);
        }
      }

      // Initialize selected split members to all accepted members
      if (data.group?.members) {
        const acceptedIds = data.group.members
          .filter(m => m.inviteStatus === "ACCEPTED")
          .map(m => m.userId);
        setSelectedMemberIds(acceptedIds);
      }

    } catch (err) {
      console.error("Error loading group board details:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchGroupDetails();
    }
  }, [groupId, user]);

  const activeMembers = useMemo(() => {
    if (!group?.members) return [];
    return group.members.filter(m => m.inviteStatus === "ACCEPTED");
  }, [group]);

  const handleCopyInviteCode = () => {
    if (!group?.inviteCode) return;
    navigator.clipboard.writeText(group.inviteCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleInviteUser = async (e) => {
    e.preventDefault();
    setInviteError("");
    setInviteResult(null);

    if (!inviteEmail.trim()) return;

    setInviting(true);
    try {
      const res = await fetch("/api/splitwise/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupId, email: inviteEmail.trim().toLowerCase() }),
      });

      const data = await res.json();
      if (!res.ok) {
        setInviteError(data.error || "Failed to invite user.");
        return;
      }

      setInviteResult(data);
      setInviteEmail("");
      fetchGroupDetails();
    } catch {
      setInviteError("Network error. Please try again.");
    } finally {
      setInviting(false);
    }
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    setExpenseError("");

    const parsedAmount = parseFloat(expenseAmount);
    if (!expenseDesc.trim()) {
      setExpenseError("Description is required.");
      return;
    }
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setExpenseError("Please enter a valid amount.");
      return;
    }
    if (!paidById) {
      setExpenseError("Payer must be selected.");
      return;
    }
    if (splitMethod === "SELECTED" && selectedMemberIds.length === 0) {
      setExpenseError("At least one member must be selected to split.");
      return;
    }

    setSubmittingExpense(true);
    try {
      const res = await fetch("/api/splitwise/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId,
          description: expenseDesc.trim(),
          totalAmount: parsedAmount,
          paidById,
          splitMethod,
          selectedMemberIds: splitMethod === "ALL" ? activeMembers.map(m => m.userId) : selectedMemberIds
        }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        setExpenseError(errorData.error || "Failed to add expense.");
        return;
      }

      setExpenseDesc("");
      setExpenseAmount("");
      setShowExpenseModal(false);
      fetchGroupDetails();
    } catch {
      setExpenseError("Network error. Please try again.");
    } finally {
      setSubmittingExpense(false);
    }
  };

  const handleSettleUp = async (e) => {
    e.preventDefault();
    setSettleError("");

    const parsedAmount = parseFloat(settleAmount);
    if (!settlePayerId || !settlePayeeId) {
      setSettleError("Both payer and receiver must be selected.");
      return;
    }
    if (settlePayerId === settlePayeeId) {
      setSettleError("Cannot settle debt with yourself.");
      return;
    }
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setSettleError("Please enter a valid settlement amount.");
      return;
    }

    setSubmittingSettle(true);
    try {
      const res = await fetch("/api/splitwise/settle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId,
          paidById: settlePayerId,
          paidToId: settlePayeeId,
          amount: parsedAmount
        }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        setSettleError(errorData.error || "Failed to settle balance.");
        return;
      }

      setSettleAmount("");
      setShowSettleModal(false);
      fetchGroupDetails();
    } catch {
      setSettleError("Network error. Please try again.");
    } finally {
      setSubmittingSettle(false);
    }
  };

  const handleLeaveGroup = () => {
    setShowLeaveModal(true);
  };

  const confirmLeaveGroup = async () => {
    setIsLeaving(true);
    try {
      const res = await fetch(`/api/splitwise/groups/${groupId}/leave`, {
        method: "POST"
      });
      if (res.ok) {
        router.replace("/splitwise");
      } else {
        const data = await res.json();
        alert(data.error || "Failed to leave group.");
        setIsLeaving(false);
        setShowLeaveModal(false);
      }
    } catch (err) {
      alert("Network error while trying to leave group.");
      setIsLeaving(false);
      setShowLeaveModal(false);
    }
  };

  // Toggle member checked state for custom split lists
  const handleToggleMemberSelection = (userId) => {
    setSelectedMemberIds(prev => 
      prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
    );
  };

  // Pre-fill Settle Up values based on active debt item
  const openSettleModalWithDetails = (fromId, toId, amount) => {
    setSettlePayerId(fromId);
    setSettlePayeeId(toId);
    setSettleAmount(amount.toString());
    setShowSettleModal(true);
  };

  const handleSettlePayerChange = (payerId) => {
    setSettlePayerId(payerId);
    const match = debts.find(d => d.fromId === payerId && d.toId === settlePayeeId);
    setSettleAmount(match ? match.amount.toString() : "");
  };

  const handleSettlePayeeChange = (payeeId) => {
    setSettlePayeeId(payeeId);
    const match = debts.find(d => d.fromId === settlePayerId && d.toId === payeeId);
    setSettleAmount(match ? match.amount.toString() : "");
  };

  const openSettleModalDefault = () => {
    if (!user) {
      setShowSettleModal(true);
      return;
    }
    // Find first debt where current user owes money
    const myDebt = debts.find(d => d.fromId === user.id);
    if (myDebt) {
      setSettlePayerId(user.id);
      setSettlePayeeId(myDebt.toId);
      setSettleAmount(myDebt.amount.toString());
    } else {
      // Find first debt in general
      const anyDebt = debts[0];
      if (anyDebt) {
        setSettlePayerId(anyDebt.fromId);
        setSettlePayeeId(anyDebt.toId);
        setSettleAmount(anyDebt.amount.toString());
      } else {
        // Fallback
        setSettlePayerId(user.id);
        const firstOther = activeMembers.find(m => m.userId !== user.id);
        setSettlePayeeId(firstOther ? firstOther.userId : "");
        setSettleAmount("");
      }
    }
    setShowSettleModal(true);
  };

  const formattedTimeline = useMemo(() => {
    const combined = [
      ...expenses.map(e => ({
        id: e.id,
        type: "EXPENSE",
        desc: e.description,
        amount: e.totalAmount,
        paidByName: e.paidBy?.email === user?.emailAddresses?.[0]?.emailAddress ? "You" : e.paidBy?.email,
        date: new Date(e.date),
        raw: e
      })),
      ...settlements.map(s => ({
        id: s.id,
        type: "SETTLEMENT",
        desc: "Settled Balance",
        amount: s.amount,
        paidByName: s.paidBy?.email === user?.emailAddresses?.[0]?.emailAddress ? "You" : s.paidBy?.email,
        paidToName: s.paidTo?.email === user?.emailAddresses?.[0]?.emailAddress ? "You" : s.paidTo?.email,
        date: new Date(s.date),
        raw: s
      }))
    ];
    // Sort descending by date
    return combined.sort((a, b) => b.date - a.date);
  }, [expenses, settlements, user]);

  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground font-sans selection:bg-emerald-500/30 selection:text-emerald-300 transition-colors duration-200">
      
      {/* Navigation Header */}
      <header className="sticky top-0 z-50 border-b border-header-border bg-header-bg backdrop-blur-md transition-colors duration-200">
        <div className="flex items-center justify-between max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Link href="/splitwise" className="p-2 rounded-xl border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground transition-all cursor-pointer shadow-sm mr-1.5">
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <img src="/logo1.svg" alt="LAXMI Logo" className="h-9 w-9 object-contain" />
            <span className="text-xl font-extrabold tracking-wider text-foreground uppercase">
              LAXMI
            </span>
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/splitwise"
              className="inline-flex items-center justify-center px-3.5 py-2 text-xs font-bold text-muted-foreground hover:text-foreground bg-muted rounded-xl transition-all shadow-sm h-9"
            >
              All Groups
            </Link>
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

      {loading ? (
        <div className="flex-grow flex items-center justify-center py-32">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500" />
        </div>
      ) : !group ? (
        <div className="flex-grow flex flex-col items-center justify-center text-center py-20">
          <AlertTriangle className="w-12 h-12 text-rose-500 mb-3" />
          <p className="font-semibold text-muted-foreground">Group not found or unauthorized.</p>
        </div>
      ) : (
        <main className="flex-grow max-w-7xl w-full mx-auto px-6 py-8">
          
          {/* Header Card */}
          <div className="rounded-2xl border border-card-border bg-card-bg backdrop-blur-md p-6 mb-8 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-sm">
            <div className="flex flex-col gap-1.5">
              <span className="px-2.5 py-0.5 rounded-full border border-border text-[9px] uppercase font-bold tracking-wider text-muted-foreground bg-muted w-fit">
                {group.category} Category
              </span>
              <h2 className="text-2xl font-extrabold text-foreground">{group.name}</h2>
              <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground mt-1">
                <span className="flex items-center gap-1 font-semibold text-foreground">
                  <Users className="w-3.5 h-3.5 text-muted-foreground" /> {activeMembers.length} active members
                </span>
                {group.startDate && group.endDate && (
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    {new Date(group.startDate).toLocaleDateString("en-IN", { month: "short", day: "numeric" })} - {new Date(group.endDate).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" })}
                  </span>
                )}
                <span className="flex items-center gap-1.5 border border-emerald-500/20 bg-emerald-550/5 text-emerald-500 px-2 py-0.5 rounded font-mono font-bold select-all">
                  Code: {group.inviteCode}
                  <button onClick={handleCopyInviteCode} className="hover:text-emerald-400 cursor-pointer">
                    {copiedCode ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  </button>
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleLeaveGroup}
                disabled={isLeaving}
                className="group flex-1 md:flex-none inline-flex items-center justify-center p-2.5 text-sm font-semibold text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-xl hover:bg-rose-500/20 transition-all duration-500 shadow-sm cursor-pointer disabled:opacity-50"
              >
                {isLeaving ? (
                  <span className="whitespace-nowrap px-1.5">Leaving...</span>
                ) : (
                  <>
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span className="whitespace-nowrap overflow-hidden transition-all duration-500 ease-in-out max-w-0 opacity-0 ml-0 group-hover:max-w-[100px] group-hover:opacity-100 group-hover:ml-2">
                      Leave Group
                    </span>
                  </>
                )}
              </button>
              <button
                onClick={openSettleModalDefault}
                className="flex-1 md:flex-none inline-flex items-center justify-center px-4 py-2.5 text-sm font-semibold text-foreground bg-card border border-border rounded-xl hover:bg-muted transition-all shadow-sm cursor-pointer"
              >
                Settle Up
              </button>
              <button
                onClick={() => setShowExpenseModal(true)}
                className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-bold text-zinc-950 bg-gradient-to-r from-emerald-400 to-teal-400 rounded-xl hover:from-emerald-300 hover:to-teal-300 transition-all shadow-lg shadow-emerald-500/10 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Expense
              </button>
            </div>
          </div>

          {/* Grid Layout: Left Column = Tabs Board, Right Column = Members / Invites */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            
            {/* Board Column (2/3 width on wide screens) */}
            <div className="lg:col-span-2 flex flex-col gap-6">
              
              {/* Tab Selector */}
              <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-muted border border-border w-fit">
                <button
                  onClick={() => setActiveTab("expenses")}
                  className={`px-5 py-2 text-sm font-bold rounded-xl transition-all cursor-pointer ${
                    activeTab === "expenses"
                      ? "bg-emerald-500 text-zinc-950 shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Expenses & Settlements
                </button>
                <button
                  onClick={() => setActiveTab("balances")}
                  className={`px-5 py-2 text-sm font-bold rounded-xl transition-all cursor-pointer ${
                    activeTab === "balances"
                      ? "bg-emerald-500 text-zinc-950 shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Balances tab
                </button>
              </div>

              {/* EXPENSES TAB */}
              {activeTab === "expenses" && (
                <div className="rounded-2xl border border-card-border bg-card-bg p-6 flex flex-col gap-4 min-h-[300px]">
                  <h3 className="text-lg font-bold text-foreground">Timeline</h3>
                  {formattedTimeline.length === 0 ? (
                    <div className="flex-grow flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
                      <CreditCard className="w-10 h-10 mb-2.5 opacity-60" />
                      <p className="text-sm font-medium">No expenses logged yet.</p>
                      <p className="text-xs mt-1">Click "Add Expense" to log your first shared cost.</p>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3.5">
                      {formattedTimeline.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between text-sm p-4 border border-card-border bg-trans-bg-1 rounded-xl shadow-sm"
                        >
                          <div className="flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-lg flex items-center justify-center border font-semibold text-base ${
                              item.type === "EXPENSE"
                                ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-500"
                                : "bg-rose-500/10 border-rose-500/20 text-rose-500"
                            }`}>
                              {item.type === "EXPENSE" ? "💸" : "🤝"}
                            </div>
                            <div>
                              <p className="font-semibold text-foreground">{item.desc}</p>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {item.type === "EXPENSE" ? (
                                  <>Paid by <span className="font-medium text-foreground">{item.paidByName}</span></>
                                ) : (
                                  <><span className="font-medium text-foreground">{item.paidByName}</span> paid <span className="font-medium text-foreground">{item.paidToName}</span></>
                                )}
                                 • {new Date(item.date).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" })}
                              </p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className={`font-bold text-base ${item.type === "EXPENSE" ? "text-foreground" : "text-emerald-500"}`}>
                              ₹{item.amount.toLocaleString("en-IN")}
                            </p>
                            {item.type === "EXPENSE" && (
                              <p className="text-[10px] text-muted-foreground mt-0.5">
                                Split with {item.raw.splits?.length || 1} people
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* BALANCES TAB */}
              {activeTab === "balances" && (
                <div className="flex flex-col gap-6">
                  
                  {/* Debt minimization list */}
                  <div className="rounded-2xl border border-card-border bg-card-bg p-6 flex flex-col gap-4">
                    <h3 className="text-lg font-bold text-foreground">Simplified Debts</h3>
                    {debts.length === 0 ? (
                      <div className="py-12 text-center text-muted-foreground flex flex-col items-center justify-center">
                        <UserCheck className="w-10 h-10 mb-2.5 text-emerald-500 opacity-80" />
                        <p className="text-sm font-semibold text-foreground">Everything is settled up!</p>
                        <p className="text-xs mt-1">No group member owes anyone money.</p>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-3">
                        {debts.map((debt, index) => {
                          const isYouDebtor = debt.fromId === user?.id;
                          return (
                            <div
                              key={index}
                              className="flex items-center justify-between text-sm p-4 border border-card-border bg-trans-bg-1 rounded-xl shadow-sm"
                            >
                              <div>
                                <p className="text-foreground">
                                  <span className="font-bold">{isYouDebtor ? "You" : debt.fromEmail}</span>
                                  {" owes "}
                                  <span className="font-bold">{debt.toId === user?.id ? "You" : debt.toEmail}</span>
                                </p>
                                <p className="text-[10px] text-rose-500 font-semibold mt-1">
                                  Balance: -₹{debt.amount.toLocaleString("en-IN")}
                                </p>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="font-bold text-base text-rose-500">
                                  ₹{debt.amount.toLocaleString("en-IN")}
                                </span>
                                {isYouDebtor && (
                                  <button
                                    onClick={() => openSettleModalWithDetails(debt.fromId, debt.toId, debt.amount)}
                                    className="px-3 py-1.5 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 rounded-lg cursor-pointer transition-colors shadow-sm"
                                  >
                                    Settle Debt
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Net Ledger listing */}
                  <div className="rounded-2xl border border-card-border bg-card-bg p-6 flex flex-col gap-4">
                    <h3 className="text-lg font-bold text-foreground">Individual Ledgers</h3>
                    <div className="flex flex-col gap-3">
                      {balances.map((bal) => {
                        const isPositive = bal.netBalance > 0;
                        const isZero = Math.abs(bal.netBalance) < 0.01;
                        return (
                          <div
                            key={bal.userId}
                            className="flex items-center justify-between text-sm p-3.5 border border-card-border bg-trans-bg-1 rounded-xl shadow-sm"
                          >
                            <span className="font-semibold text-foreground">
                              {bal.userId === user?.id ? "You (Personal)" : bal.email}
                            </span>
                            <span className={`font-bold ${isZero ? "text-muted-foreground" : isPositive ? "text-emerald-500" : "text-rose-500"}`}>
                              {isZero ? "Settled" : isPositive ? `Gets back ₹${bal.netBalance}` : `Owes ₹${Math.abs(bal.netBalance)}`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                </div>
              )}

            </div>

            {/* Right Column (Members List & Inviting, 1/3 width) */}
            <div className="flex flex-col gap-6 lg:col-span-1">
              
              {/* Member Invite Panel */}
              <div className="rounded-2xl border border-card-border bg-card-bg p-6 shadow-sm flex flex-col gap-4">
                <h3 className="text-base font-bold text-foreground">Add Member</h3>
                <p className="text-xs text-muted-foreground">Type a registered LAXMI email to invite them directly, or get a shareable code for new users.</p>
                
                {inviteError && <p className="text-xs text-rose-500 font-semibold">{inviteError}</p>}
                
                {inviteResult && (
                  <div className="p-3 border rounded-xl text-xs bg-trans-bg-2 flex flex-col gap-2">
                    <p className={`font-bold ${inviteResult.userExists ? "text-emerald-500" : "text-amber-500"}`}>
                      {inviteResult.userExists ? "User Invited!" : "User Not Registered"}
                    </p>
                    <p className="text-muted-foreground leading-relaxed">
                      {inviteResult.userExists 
                        ? inviteResult.message 
                        : "This email is not yet registered. Ask them to join LAXMI and share this invite code with them:"}
                    </p>
                    {!inviteResult.userExists && (
                      <div className="flex items-center justify-between gap-1 p-2 bg-background border rounded-lg mt-1 select-all font-mono font-bold text-foreground">
                        <span>{inviteResult.inviteCode}</span>
                        <button onClick={handleCopyInviteCode} className="hover:text-primary cursor-pointer text-muted-foreground">
                          {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <form onSubmit={handleInviteUser} className="flex gap-2">
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="friend@email.com"
                    className="flex-grow px-3.5 py-2.5 text-sm bg-background border border-border rounded-xl text-foreground placeholder-muted-foreground focus:outline-none focus:border-emerald-500 transition-colors"
                    required
                  />
                  <button
                    type="submit"
                    disabled={inviting}
                    className="px-4 py-2.5 text-xs font-bold text-zinc-950 bg-emerald-500 hover:bg-emerald-400 rounded-xl transition-all cursor-pointer shadow-sm"
                  >
                    {inviting ? "Inviting" : "Invite"}
                  </button>
                </form>
              </div>

              {/* Members List */}
              <div className="rounded-2xl border border-card-border bg-card-bg p-6 shadow-sm flex flex-col gap-4">
                <h3 className="text-base font-bold text-foreground flex items-center justify-between">
                  <span>Group Members</span>
                  <span className="text-xs text-muted-foreground font-normal">{group.members?.length || 0} total</span>
                </h3>
                <div className="flex flex-col gap-3">
                  {group.members?.map((m) => (
                    <div
                      key={m.id}
                      className={`flex items-center justify-between text-xs p-3.5 border border-card-border rounded-xl ${
                        m.inviteStatus === "LEFT" ? "bg-background opacity-70" : "bg-trans-bg-1"
                      }`}
                    >
                      <div className="flex flex-col">
                        <span className={`font-semibold ${m.inviteStatus === "LEFT" ? "text-muted-foreground" : "text-foreground"}`}>
                          {m.userId === user?.id ? "You" : m.user.email}
                          {m.inviteStatus === "LEFT" && " (Past Member)"}
                        </span>
                        <span className="text-[10px] text-muted-foreground mt-0.5">
                          {m.userId === user?.id ? "Group Owner" : "Member"}
                        </span>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wide ${
                        m.inviteStatus === "ACCEPTED"
                          ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-500"
                          : m.inviteStatus === "LEFT"
                          ? "bg-rose-500/10 border border-rose-500/20 text-rose-500"
                          : "bg-amber-500/10 border border-amber-500/20 text-amber-500"
                      }`}>
                        {m.inviteStatus}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

            </div>

          </div>

        </main>
      )}

      {/* ADD EXPENSE MODAL */}
      {showExpenseModal && (
        <div className="fixed inset-0 bg-zinc-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-card-bg border border-card-border rounded-2xl w-full max-w-md p-6 relative shadow-2xl flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => { setShowExpenseModal(false); setExpenseError(""); }}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-bold text-foreground">Add Expense Split</h3>
            {expenseError && <p className="text-xs text-rose-500 font-semibold">{expenseError}</p>}
            
            <form onSubmit={handleAddExpense} className="flex flex-col gap-4">
              <div>
                <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">Description</label>
                <input
                  type="text"
                  value={expenseDesc}
                  onChange={(e) => setExpenseDesc(e.target.value)}
                  placeholder="e.g. Dinner, Airbnb"
                  className="w-full px-4 py-2.5 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:border-emerald-500 transition-colors"
                  required
                />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">Amount (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={expenseAmount}
                    onChange={(e) => setExpenseAmount(e.target.value)}
                    placeholder="1200"
                    className="w-full px-4 py-2.5 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:border-emerald-500 transition-colors"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">Paid By</label>
                  <select
                    value={paidById}
                    onChange={(e) => setPaidById(e.target.value)}
                    className="w-full px-4 py-2.5 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:border-emerald-500 transition-colors"
                  >
                    {activeMembers.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.userId === user?.id ? "You" : m.user.email}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">Split Method</label>
                <div className="flex gap-2 p-1 bg-muted border border-border rounded-xl">
                  <button
                    type="button"
                    onClick={() => { setSplitMethod("ALL"); setSelectedMemberIds(activeMembers.map(m => m.userId)); }}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${
                      splitMethod === "ALL" ? "bg-emerald-500 text-zinc-950 shadow-sm" : "text-muted-foreground"
                    }`}
                  >
                    All Members
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplitMethod("SELECTED")}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${
                      splitMethod === "SELECTED" ? "bg-emerald-500 text-zinc-950 shadow-sm" : "text-muted-foreground"
                    }`}
                  >
                    Selected Members
                  </button>
                </div>
              </div>

              {splitMethod === "SELECTED" && (
                <div className="flex flex-col gap-2 max-h-40 overflow-y-auto border border-border p-3 rounded-xl bg-background">
                  <span className="text-[10px] font-bold text-muted-foreground block uppercase tracking-wider mb-1">Split equally among:</span>
                  {activeMembers.map((m) => (
                    <label key={m.userId} className="flex items-center justify-between text-xs p-2 rounded hover:bg-muted cursor-pointer transition-colors">
                      <span className="text-foreground font-medium">{m.userId === user?.id ? "You" : m.user.email}</span>
                      <input
                        type="checkbox"
                        checked={selectedMemberIds.includes(m.userId)}
                        onChange={() => handleToggleMemberSelection(m.userId)}
                        className="w-4 h-4 accent-emerald-500 rounded border-border focus:ring-emerald-500"
                      />
                    </label>
                  ))}
                </div>
              )}

              <button
                type="submit"
                disabled={submittingExpense}
                className="w-full py-3 mt-2 text-sm font-bold text-zinc-950 bg-gradient-to-r from-emerald-400 to-teal-400 rounded-xl hover:from-emerald-300 hover:to-teal-300 transition-all cursor-pointer shadow-lg disabled:opacity-60"
              >
                {submittingExpense ? "Submitting..." : "Add Expense"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* SETTLE UP MODAL */}
      {showSettleModal && (
        <div className="fixed inset-0 bg-zinc-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-card-bg border border-card-border rounded-2xl w-full max-w-md p-6 relative shadow-2xl flex flex-col gap-4">
            <button
              onClick={() => { setShowSettleModal(false); setSettleError(""); }}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-bold text-foreground">Record Settlement</h3>
            {settleError && <p className="text-xs text-rose-500 font-semibold">{settleError}</p>}
            
            <form onSubmit={handleSettleUp} className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">From (Payer)</label>
                  <select
                    value={settlePayerId}
                    onChange={(e) => handleSettlePayerChange(e.target.value)}
                    className="w-full px-4 py-2.5 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:border-emerald-500 transition-colors"
                  >
                    {activeMembers.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.userId === user?.id ? "You" : m.user.email}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">To (Receiver)</label>
                  <select
                    value={settlePayeeId}
                    onChange={(e) => handleSettlePayeeChange(e.target.value)}
                    className="w-full px-4 py-2.5 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:border-emerald-500 transition-colors"
                  >
                    {activeMembers.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.userId === user?.id ? "You" : m.user.email}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">Amount Paid (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(e.target.value)}
                  placeholder="e.g. 400"
                  className="w-full px-4 py-2.5 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:border-emerald-500 transition-colors"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submittingSettle}
                className="w-full py-3 mt-2 text-sm font-bold text-zinc-950 bg-gradient-to-r from-emerald-400 to-teal-400 rounded-xl hover:from-emerald-300 hover:to-teal-300 transition-all cursor-pointer shadow-lg disabled:opacity-60"
              >
                {submittingSettle ? "Recording..." : "Record Payment"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* LEAVE GROUP MODAL */}
      {showLeaveModal && (
        <div className="fixed inset-0 bg-zinc-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-card-bg border border-card-border rounded-2xl w-full max-w-sm p-6 relative shadow-2xl flex flex-col gap-4 text-center">
            <div className="mx-auto flex items-center justify-center w-12 h-12 rounded-full bg-rose-500/10 mb-2">
              <AlertTriangle className="w-6 h-6 text-rose-500" />
            </div>
            
            {debts.filter(d => d.fromId === user?.id).length > 0 ? (
              <>
                <h3 className="text-xl font-bold text-foreground">Cannot Leave Group</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  You cannot leave this group because you still have outstanding debts to pay. Please settle up first.
                </p>
                <div className="flex flex-col gap-2 mt-2 text-left">
                  {debts.filter(d => d.fromId === user?.id).map((d, i) => (
                    <div key={i} className="flex justify-between items-center bg-rose-500/5 p-3 rounded-xl text-xs border border-rose-500/20 text-foreground font-medium">
                      <span>Owe to <span className="font-bold text-rose-500">{d.toEmail}</span></span>
                      <span className="font-bold text-rose-500">₹{d.amount.toLocaleString("en-IN")}</span>
                    </div>
                  ))}
                </div>
                <div className="flex gap-3 mt-4">
                  <button
                    onClick={() => setShowLeaveModal(false)}
                    className="flex-1 py-2.5 text-sm font-bold text-foreground bg-muted hover:bg-muted/80 rounded-xl transition-all cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 className="text-xl font-bold text-foreground">Leave Group?</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Are you sure you want to leave this group? Your past expenses will remain, but you won't be able to add new ones or see future expenses.
                </p>
                <div className="flex gap-3 mt-4">
                  <button
                    onClick={() => setShowLeaveModal(false)}
                    disabled={isLeaving}
                    className="flex-1 py-2.5 text-sm font-bold text-foreground bg-muted hover:bg-muted/80 rounded-xl transition-all cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={confirmLeaveGroup}
                    disabled={isLeaving}
                    className="flex-1 py-2.5 text-sm font-bold text-white bg-rose-500 hover:bg-rose-600 rounded-xl transition-all cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {isLeaving ? "Leaving..." : "Yes, Leave"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
