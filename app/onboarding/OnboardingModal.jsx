"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * OnboardingModal
 *
 * Displayed on the user's first login. Collects:
 *   - Initial bank balance
 *   - Bank keywords (comma-separated)
 *   - Gmail read consent
 *
 * On submit: POSTs to /api/gmail/watch then redirects to /dashboard
 */
export default function OnboardingModal({ onComplete }) {
  const router = useRouter();

  const [initialBalance, setInitialBalance] = useState("");
  const [keywordsInput, setKeywordsInput] = useState("");
  const [consent, setConsent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [gmailWarning, setGmailWarning] = useState(""); // non-blocking warning
  const [step, setStep] = useState(1); // 1 = welcome, 2 = form, 3 = success

  // Parse comma-separated keywords into a cleaned array
  const parsedKeywords = keywordsInput
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setGmailWarning("");

    if (!consent) {
      setError("You must agree to Gmail read-only access to enable auto-tracking.");
      return;
    }
    if (!initialBalance || parseFloat(initialBalance) < 0) {
      setError("Please enter a valid starting balance (can be 0).");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/gmail/watch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          initial_balance: parseFloat(initialBalance),
          bank_keywords: parsedKeywords,
          consent_given: true,
        }),
      });

      const data = await res.json();

      // Fatal error — show in form and stay on step 2
      if (!res.ok) {
        setError(data.error ?? "Setup failed. Please try again.");
        return;
      }

      // Non-fatal Gmail warning — show on success screen
      if (data.gmailWatchError) {
        setGmailWarning(data.gmailWatchError);
      }

      setStep(3); // Always advance to success
      setTimeout(() => {
        if (onComplete) onComplete();
        else router.refresh();
      }, data.gmailWatchError ? 4000 : 1500); // Give more time to read warning
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    /* Backdrop */
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="relative w-full max-w-lg bg-background border border-card-border rounded-3xl shadow-2xl overflow-hidden">
        
        {/* Decorative gradient top bar */}
        <div className="h-1 w-full bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-500" />

        <div className="p-8">
          {/* ── Step 1: Welcome ─────────────────────────────────────────── */}
          {step === 1 && (
            <div className="flex flex-col items-center text-center gap-6">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                <svg className="w-8 h-8 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" />
                </svg>
              </div>
              
              <div>
                <h2 className="text-2xl font-extrabold text-foreground mb-2">
                  Set Up Auto-Tracking
                </h2>
                <p className="text-muted-foreground text-sm leading-relaxed">
                  LAXMI can automatically detect bank transaction emails in your Gmail and track them for you — with <span className="text-emerald-500 font-semibold">zero manual effort</span>.
                </p>
              </div>

              <div className="w-full flex flex-col gap-3 text-left">
                {[
                  { icon: "🔒", title: "Read-Only Access", desc: "We only read transaction emails. We never send, delete, or modify anything." },
                  { icon: "⚡", title: "Real-Time Updates", desc: "Transactions appear on your dashboard the moment your bank sends the email." },
                  { icon: "🎯", title: "Smart Filtering", desc: "Tell us which banks you use — we only parse emails from those senders." },
                ].map((item) => (
                  <div key={item.title} className="flex items-start gap-3 p-3 rounded-xl bg-card-bg border border-card-border">
                    <span className="text-xl">{item.icon}</span>
                    <div>
                      <p className="text-sm font-semibold text-foreground">{item.title}</p>
                      <p className="text-xs text-muted-foreground">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>

              <button
                onClick={() => setStep(2)}
                className="w-full py-3 text-sm font-semibold text-zinc-950 bg-gradient-to-r from-emerald-400 to-teal-400 rounded-xl hover:from-emerald-300 hover:to-teal-300 hover:scale-[1.01] shadow-lg shadow-emerald-500/10 transition-all duration-200 cursor-pointer"
              >
                Get Started →
              </button>
            </div>
          )}

          {/* ── Step 2: Form ─────────────────────────────────────────────── */}
          {step === 2 && (
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              <div>
                <h2 className="text-xl font-extrabold text-foreground mb-1">Configure Your Account</h2>
                <p className="text-xs text-muted-foreground">This takes 30 seconds and you can change these later.</p>
              </div>

              {error && (
                <div className="px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-medium">
                  {error}
                </div>
              )}

              {/* Initial Balance */}
              <div>
                <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">
                  Current Bank Balance (₹)
                </label>
                <input
                  type="number"
                  value={initialBalance}
                  onChange={(e) => setInitialBalance(e.target.value)}
                  placeholder="e.g. 25000"
                  min="0"
                  step="0.01"
                  required
                  className="w-full px-4 py-2.5 bg-card-bg border border-border rounded-xl text-foreground placeholder-muted-foreground focus:outline-none focus:border-emerald-500 transition-colors text-sm"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Enter your current balance. LAXMI will auto-update it as transactions come in.
                </p>
              </div>

              {/* Bank Keywords */}
              <div>
                <label className="block text-xs font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">
                  Your Banks / Keywords
                </label>
                <input
                  type="text"
                  value={keywordsInput}
                  onChange={(e) => setKeywordsInput(e.target.value)}
                  placeholder="e.g. HDFC, SBI, ICICI, Kotak"
                  className="w-full px-4 py-2.5 bg-card-bg border border-border rounded-xl text-foreground placeholder-muted-foreground focus:outline-none focus:border-emerald-500 transition-colors text-sm"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Comma-separated. Only emails containing these keywords will be parsed.
                </p>
                {parsedKeywords.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {parsedKeywords.map((kw) => (
                      <span key={kw} className="px-2 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 text-xs font-medium">
                        {kw}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Consent Checkbox */}
              <label className="flex items-start gap-3 cursor-pointer p-4 rounded-xl bg-card-bg border border-card-border hover:border-emerald-500/30 transition-colors">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-emerald-500 cursor-pointer"
                />
                <span className="text-xs text-muted-foreground leading-relaxed">
                  I authorize LAXMI to <span className="text-foreground font-medium">read-only access</span> my Gmail inbox to detect and parse bank transaction emails. I understand that no emails will be sent, modified, or deleted. I can revoke this at any time.
                </span>
              </label>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="flex-1 py-3 text-sm font-medium text-muted-foreground bg-card-bg border border-border rounded-xl hover:bg-muted transition-colors cursor-pointer"
                >
                  ← Back
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !consent}
                  className="flex-[2] py-3 text-sm font-semibold text-zinc-950 bg-gradient-to-r from-emerald-400 to-teal-400 rounded-xl hover:from-emerald-300 hover:to-teal-300 hover:scale-[1.01] shadow-lg shadow-emerald-500/10 transition-all duration-200 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:scale-100"
                >
                  {isSubmitting ? (
                    <span className="flex items-center justify-center gap-2">
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Setting up...
                    </span>
                  ) : (
                    "Enable Auto-Tracking ✓"
                  )}
                </button>
              </div>
            </form>
          )}

          {/* ── Step 3: Success ──────────────────────────────────────────── */}
          {step === 3 && (
            <div className="flex flex-col items-center text-center gap-4 py-4">
              {gmailWarning ? (
                <>
                  <div className="w-16 h-16 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center">
                    <svg className="w-8 h-8 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                  </div>
                  <h2 className="text-xl font-extrabold text-foreground">Onboarding Saved</h2>
                  <p className="text-sm text-amber-500 font-medium">
                    Gmail watch could not be registered:
                  </p>
                  <p className="text-xs text-muted-foreground max-w-sm leading-relaxed px-4">
                    {gmailWarning}
                  </p>
                  <p className="text-xs text-muted-foreground mt-2">
                    Redirecting you to the dashboard...
                  </p>
                </>
              ) : (
                <>
                  <div className="w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
                    <svg className="w-8 h-8 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h2 className="text-xl font-extrabold text-foreground">You're all set!</h2>
                  <p className="text-sm text-muted-foreground">
                    Gmail auto-tracking is now active. New bank transactions will appear on your dashboard in real-time.
                  </p>
                </>
              )}
              <div className="w-full h-1 bg-muted rounded-full overflow-hidden mt-2">
                <div className="h-1 bg-gradient-to-r from-emerald-400 to-teal-400 rounded-full animate-[loading_1.5s_ease-in-out_forwards]" style={{ width: '100%', animation: 'width 1.5s ease-in-out' }} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
