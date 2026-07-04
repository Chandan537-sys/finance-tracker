"use client";

import { SignInButton, SignUpButton, Show, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { useTheme } from "./ThemeProvider";

export default function Home() {
  const { theme, toggleTheme } = useTheme();

  const scrollToSection = (e, id) => {
    e.preventDefault();
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground font-sans selection:bg-emerald-500/30 selection:text-emerald-300 transition-colors duration-200">
      
      {/* Background Decorative Gradients */}
      <div 
        className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-[600px] pointer-events-none overflow-hidden select-none transition-opacity duration-200"
        style={{ opacity: 'var(--gradient-opacity)' }}
      >
        <div className="absolute -top-40 left-1/4 w-[500px] h-[500px] bg-emerald-500 rounded-full blur-[120px]" />
        <div className="absolute -top-20 right-1/4 w-[400px] h-[400px] bg-teal-500 rounded-full blur-[100px]" />
      </div>

      {/* Navigation Header */}
      <header className="sticky top-0 z-50 border-b border-header-border bg-header-bg backdrop-blur-md transition-colors duration-200">
        <div className="flex items-center justify-between max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center gap-2.5">
            <img src="/logo1.svg" alt="LAXMI Logo" className="h-9 w-9 object-contain" />
            <span className="text-xl font-extrabold tracking-wider text-foreground uppercase">
              LAXMI
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-muted-foreground">
            <a href="#features" onClick={(e) => scrollToSection(e, "features")} className="hover:text-primary transition-colors cursor-pointer">Features</a>
            <a href="#demo" onClick={(e) => scrollToSection(e, "demo")} className="hover:text-primary transition-colors cursor-pointer">Interactive Demo</a>
            <a href="#pricing" onClick={(e) => scrollToSection(e, "pricing")} className="hover:text-primary transition-colors cursor-pointer">Pricing</a>
          </nav>

          <div className="flex items-center gap-4">
            {/* Theme Toggle Button */}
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

            <Show when="signed-out">
              <SignInButton mode="modal">
                <button className="px-4 py-2 text-sm font-medium text-foreground bg-card border border-border rounded-xl hover:bg-muted hover:text-foreground transition-colors shadow-sm cursor-pointer">
                  Sign In
                </button>
              </SignInButton>
            </Show>
            <Show when="signed-in">
              <div className="flex items-center gap-3">
                <Link href="/splitwise" className="px-4 py-2 text-sm font-semibold text-emerald-500 bg-emerald-550/10 border border-emerald-500/20 rounded-xl hover:bg-emerald-500/20 transition-all shadow-sm">
                  Splitwise
                </Link>
                <Link href="/dashboard" className="px-4 py-2 text-sm font-medium text-foreground bg-card border border-border rounded-xl hover:bg-muted hover:text-foreground transition-colors shadow-sm animate-fade-in">
                  Dashboard
                </Link>
                <UserButton appearance={{ elements: { avatarBox: "h-9 w-9 border border-border" } }} />
              </div>
            </Show>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-grow max-w-7xl mx-auto px-6 py-12 md:py-24 flex flex-col items-center">
        <div className="text-center max-w-3xl flex flex-col items-center mb-16">
          
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/5 text-primary text-xs font-semibold mb-8 animate-pulse">
            <span className="w-1.5 h-1.5 rounded-full bg-primary" />
            Empowering over 15,000+ smart savers
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-foreground leading-[1.1] mb-8">
            Master your money with{" "}
            <span className="bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 dark:from-emerald-400 dark:via-teal-400 dark:to-cyan-400 bg-clip-text text-transparent">
              Smart Expense Tracking
            </span>
          </h1>

          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed mb-10">
            Automate your expense tracking, set budgets, and gain deep visual insights into your spending habits. Build your wealth with zero effort.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
            <Show when="signed-out">
              <SignInButton mode="modal" forceRedirectUrl="/dashboard">
                <button className="px-8 py-4 text-base font-semibold text-zinc-950 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 rounded-2xl hover:from-emerald-300 hover:to-cyan-300 hover:scale-[1.03] shadow-xl shadow-emerald-500/15 transition-all duration-200 cursor-pointer">
                  Go to Dashboard
                </button>
              </SignInButton>
              <a href="#demo" onClick={(e) => scrollToSection(e, "demo")} className="px-8 py-4 text-base font-semibold text-foreground bg-card hover:bg-muted border border-border rounded-2xl shadow-sm transition-all duration-200">
                View Interactive Demo
              </a>
            </Show>
            <Show when="signed-in">
              <Link href="/dashboard" className="px-8 py-4 text-base font-semibold text-zinc-950 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 rounded-2xl hover:from-emerald-300 hover:to-cyan-300 hover:scale-[1.03] shadow-xl shadow-emerald-500/15 transition-all duration-200">
                Go to Dashboard
              </Link>
            </Show>
          </div>
        </div>

        {/* Interactive Mock Dashboard Section */}
        <section id="demo" className="w-full max-w-5xl mb-24">
          <div className="rounded-3xl border border-card-border bg-card-bg backdrop-blur-md p-6 sm:p-8 shadow-2xl relative overflow-hidden group transition-colors duration-200">
            
            {/* Top Bar simulating a browser window */}
            <div className="flex items-center justify-between pb-6 mb-6 border-b border-card-border">
              <div className="flex gap-2">
                <span className="w-3.5 h-3.5 rounded-full bg-rose-500/80" />
                <span className="w-3.5 h-3.5 rounded-full bg-amber-500/80" />
                <span className="w-3.5 h-3.5 rounded-full bg-emerald-500/80" />
              </div>
              <div className="px-6 py-1 text-xs text-zinc-550 bg-muted border border-card-border rounded-lg select-none">
                dashboard.laxmi.com
              </div>
              <div className="w-14" />
            </div>

            {/* Grid simulating Dashboard Widgets */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              
              {/* Card 1: Balance Summary */}
              <div className="rounded-2xl border border-card-border bg-card/50 p-5 flex flex-col justify-between min-h-[160px] hover:border-emerald-500/30 hover:bg-muted/20 transition-all duration-200">
                <div>
                  <div className="flex justify-between items-center text-xs text-muted-foreground font-medium mb-2">
                    <span>TOTAL BALANCE</span>
                    <span className="text-emerald-500 font-semibold px-2 py-0.5 rounded bg-emerald-550/10">+12.4%</span>
                  </div>
                  <h3 className="text-3xl font-extrabold text-foreground tracking-tight">₹12,480.50</h3>
                </div>
                <div className="text-xs text-muted-foreground border-t border-card-border pt-3 flex justify-between">
                  <span>Monthly Income</span>
                  <span className="text-emerald-500 font-semibold">+₹4,250.00</span>
                </div>
              </div>

              {/* Card 2: Budget Overview (Graph) */}
              <div className="rounded-2xl border border-card-border bg-card/50 p-5 flex flex-col justify-between min-h-[160px] hover:border-teal-500/30 hover:bg-muted/20 transition-all duration-200">
                <div className="flex justify-between items-center text-xs text-muted-foreground font-medium mb-2">
                  <span>BUDGET OVERVIEW</span>
                  <span className="text-foreground">₹3,400 Total</span>
                </div>
                
                <div className="flex items-center justify-between mt-2">
                  {/* SVG Circular Graph */}
                  <div className="relative w-24 h-24 shrink-0">
                    <svg className="w-full h-full transform -rotate-90 drop-shadow-md" viewBox="0 0 36 36">
                      <circle cx="18" cy="18" r="15.915" fill="none" className="stroke-muted/30" strokeWidth="4" />
                      <circle 
                        cx="18" cy="18" r="15.915" fill="none" 
                        className="stroke-emerald-500" strokeWidth="4" 
                        strokeDasharray="54, 100" strokeLinecap="round" 
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-lg font-extrabold text-foreground tracking-tighter">54%</span>
                      <span className="text-[9px] text-muted-foreground -mt-1 uppercase">Spent</span>
                    </div>
                  </div>
                  
                  {/* Stats next to graph */}
                  <div className="flex flex-col gap-3 text-right">
                    <div>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Spent Amount</p>
                      <p className="text-sm font-bold text-foreground">₹1,820.50</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Available limit</p>
                      <p className="text-sm font-bold text-emerald-500">₹1,579.50</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 3: Spending Breakdown (Categories) */}
              <div className="rounded-2xl border border-card-border bg-card/50 p-5 hover:border-cyan-500/30 hover:bg-muted/20 transition-all duration-200">
                <h4 className="text-xs text-muted-foreground font-medium mb-3">SPENDING BREAKDOWN</h4>
                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-xs font-semibold text-foreground">
                      <span>Dining & Food</span>
                      <span>₹720.00</span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-1 overflow-hidden">
                      <div className="bg-emerald-500 h-1 rounded-full" style={{ width: '40%' }} />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-xs font-semibold text-foreground">
                      <span>Utilities & Subscriptions</span>
                      <span>₹450.20</span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-1 overflow-hidden">
                      <div className="bg-teal-500 h-1 rounded-full" style={{ width: '25%' }} />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-xs font-semibold text-foreground">
                      <span>Entertainment</span>
                      <span>₹350.00</span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-1 overflow-hidden">
                      <div className="bg-cyan-500 h-1 rounded-full" style={{ width: '18%' }} />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Transactions simulation */}
            <div className="mt-8 rounded-2xl border border-card-border bg-card-bg p-5">
              <h4 className="text-xs text-muted-foreground font-medium mb-4">RECENT TRANSACTIONS</h4>
              <div className="flex flex-col gap-3.5">
                
                {/* Transaction 1 */}
                <div className="flex items-center justify-between text-sm py-1 border-b border-card-border pb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center border border-card-border">
                      🍔
                    </div>
                    <div>
                      <p className="font-semibold text-foreground">The Burger House</p>
                      <p className="text-xs text-muted-foreground">Food & Dining • June 29</p>
                    </div>
                  </div>
                  <span className="font-bold text-foreground">-₹34.50</span>
                </div>

                {/* Transaction 2 */}
                <div className="flex items-center justify-between text-sm py-1 border-b border-card-border pb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center border border-card-border">
                      💼
                    </div>
                    <div>
                      <p className="font-semibold text-foreground">ACME Corp Payroll</p>
                      <p className="text-xs text-muted-foreground">Income • June 28</p>
                    </div>
                  </div>
                  <span className="font-bold text-emerald-500">+₹2,125.00</span>
                </div>

                {/* Transaction 3 */}
                <div className="flex items-center justify-between text-sm py-1 pb-1">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center border border-card-border">
                      ⚡
                    </div>
                    <div>
                      <p className="font-semibold text-foreground">Electric Grid Corp</p>
                      <p className="text-xs text-muted-foreground">Utilities • June 25</p>
                    </div>
                  </div>
                  <span className="font-bold text-foreground">-₹112.30</span>
                </div>

              </div>
            </div>

          </div>
        </section>

        {/* Features Grid Section */}
        <section id="features" className="w-full border-t border-card-border pt-24 mb-24">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-foreground mb-4">
              Everything you need for financial freedom
            </h2>
            <p className="text-muted-foreground">
              Stop messing with spreadsheets. LAXMI automates your workflows, analyzes patterns, and alerts you to keep you on budget.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            
            {/* Feature 1 */}
            <div className="rounded-2xl border border-card-border bg-card/40 p-8 hover:border-emerald-500/20 hover:bg-muted/40 transition-all duration-300 shadow-sm">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-primary mb-6">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">Real-Time Syncing</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Connect your accounts securely or input transactions directly. Watch as your balance updates in real-time instantly.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="rounded-2xl border border-card-border bg-card/40 p-8 hover:border-teal-500/20 hover:bg-muted/40 transition-all duration-300 shadow-sm">
              <div className="w-12 h-12 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-500 mb-6">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">Smart Budgets</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Set monthly spending targets for individual categories. We will notify you when you approach limits to help prevent overspending.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="rounded-2xl border border-card-border bg-card/40 p-8 hover:border-cyan-500/20 hover:bg-muted/40 transition-all duration-300 shadow-sm">
              <div className="w-12 h-12 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-500 mb-6">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">Interactive Analytics</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Filter and analyze your spending over time using simple, modern category charts. Uncover habits and maximize your monthly savings.
              </p>
            </div>

            {/* Feature 4 */}
            <div className="rounded-2xl border border-card-border bg-card/40 p-8 hover:border-violet-500/20 hover:bg-muted/40 transition-all duration-300 shadow-sm">
              <div className="w-12 h-12 rounded-xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center text-violet-500 mb-6">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">LAXMI AI Assistant</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Chat with your personalized AI financial advisor. Ask questions about your spending, get instant insights, and receive tailored investment advice.
              </p>
            </div>

            {/* Feature 5 */}
            <div className="rounded-2xl border border-card-border bg-card/40 p-8 hover:border-blue-500/20 hover:bg-muted/40 transition-all duration-300 shadow-sm">
              <div className="w-12 h-12 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-500 mb-6">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">Group Expense Splitting</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Effortlessly manage shared expenses with friends and family. Track who owes what and settle up seamlessly without the awkward conversations.
              </p>
            </div>

            {/* Feature 6 */}
            <div className="rounded-2xl border border-card-border bg-card/40 p-8 hover:border-amber-500/20 hover:bg-muted/40 transition-all duration-300 shadow-sm">
              <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 mb-6">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">Automated Email Parsing</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Connect your Gmail to automatically scan receipts and bank notifications. We instantly categorize and log your transactions with zero manual entry.
              </p>
            </div>

          </div>
        </section>

      </main>

      {/* Footer */}
      <footer className="border-t border-card-border bg-card py-8 text-center text-xs text-muted-foreground transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row justify-between items-center gap-4">
          <p>© {new Date().getFullYear()} LAXMI. All rights reserved.</p>
          <div className="flex gap-6 text-muted-foreground">
            <a href="#features" onClick={(e) => scrollToSection(e, "features")} className="hover:text-primary transition-colors">Privacy Policy</a>
            <a href="#features" onClick={(e) => scrollToSection(e, "features")} className="hover:text-primary transition-colors">Terms of Service</a>
          </div>
        </div>
      </footer>

    </div>
  );
}
