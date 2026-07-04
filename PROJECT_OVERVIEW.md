# LAXMI — Comprehensive System & Architectural Overview

Welcome to the comprehensive documentation for **LAXMI**, an intelligent personal finance tracker and collaborative bill-splitting platform. 

LAXMI automates personal expense tracking by securely parsing bank alerts directly from Gmail using a local LLM, provides premium visual analytics, and manages group ledgers via a custom Splitwise-style balance optimization model.

---

## 1. Database Architecture (Prisma & PostgreSQL)

The database layers are managed by **Prisma ORM** mapping onto a **PostgreSQL** database. 

### Prisma Database Schema (`prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
}

model User {
  id                  String          @id // Clerk User ID (e.g. user_...)
  email               String          @unique
  currentBalance      Float           @default(0.0)
  initialBalance      Float           @default(0.0)
  bankKeywords        String[]        @default([])
  consentGiven        Boolean         @default(false)
  lastHistoryId       String?
  transactions        Transaction[]
  groupMemberships    GroupMember[]
  paidExpenses        SharedExpense[]
  expenseSplits       ExpenseSplit[]
  paidSettlements     Settlement[]    @relation("PaidSettlements")
  receivedSettlements Settlement[]    @relation("ReceivedSettlements")
  createdAt           DateTime        @default(now())
  updatedAt           DateTime        @updatedAt
}

model Transaction {
  id               String   @id @default(uuid()) // UUID or Gmail Message ID (deduplication)
  userId           String
  user             User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  amount           Float
  type             String   @default("DEBIT") // DEBIT or CREDIT
  merchant         String?
  senderOrReceiver String?
  rawEmail         String?
  category         String   @default("Uncategorized")
  timestamp        DateTime @default(now())
}

enum InviteStatus {
  PENDING
  ACCEPTED
}

model Group {
  id             String          @id // Name Slug ID (e.g. 'monthly-june')
  name           String
  category       String          // 'Trip', 'Home', 'Couple', 'Other'
  startDate      DateTime?
  endDate        DateTime?
  inviteCode     String          @unique // 8-character unique alphanumeric joining code
  createdAt      DateTime        @default(now())
  updatedAt      DateTime        @updatedAt
  members        GroupMember[]
  sharedExpenses SharedExpense[]
  settlements    Settlement[]
}

model GroupMember {
  id           String       @id @default(uuid())
  groupId      String
  group        Group        @relation(fields: [groupId], references: [id], onDelete: Cascade)
  userId       String
  user         User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  inviteStatus InviteStatus @default(PENDING)
  createdAt    DateTime     @default(now())
  updatedAt    DateTime     @updatedAt

  @@unique([groupId, userId])
}

model SharedExpense {
  id          String         @id @default(uuid())
  groupId     String
  group       Group          @relation(fields: [groupId], references: [id], onDelete: Cascade)
  description String
  totalAmount Float
  paidById    String
  paidBy      User           @relation(fields: [paidById], references: [id], onDelete: Cascade)
  date        DateTime       @default(now())
  splits      ExpenseSplit[]
  createdAt   DateTime       @default(now())
  updatedAt   DateTime       @updatedAt
}

model ExpenseSplit {
  id              String        @id @default(uuid())
  sharedExpenseId String
  sharedExpense   SharedExpense @relation(fields: [sharedExpenseId], references: [id], onDelete: Cascade)
  userId          String
  user            User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  amountOwed      Float
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  @@unique([sharedExpenseId, userId])
}

model Settlement {
  id        String   @id @default(uuid())
  groupId   String
  group     Group    @relation(fields: [groupId], references: [id], onDelete: Cascade)
  paidById  String
  paidBy    User     @relation("PaidSettlements", fields: [paidById], references: [id], onDelete: Cascade)
  paidToId  String
  paidTo    User     @relation("ReceivedSettlements", fields: [paidToId], references: [id], onDelete: Cascade)
  amount    Float
  date      DateTime @default(now())
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}
```

### Table Relationships
1. **`User` ↔ `Transaction` (1:N)**: A user has many personal banking transactions.
2. **`User` ↔ `GroupMember` ↔ `Group` (N:M)**: Users join multiple groups and groups contain multiple members through this intermediary table, which includes a status representing their invite lifecycle (`PENDING` or `ACCEPTED`).
3. **`Group` ↔ `SharedExpense` (1:N)**: Logged group bills belong to a specific group.
4. **`User` ↔ `SharedExpense` (1:N)**: Indicates which member paid for the shared expense (`paidById`).
5. **`SharedExpense` ↔ `ExpenseSplit` ↔ `User` (N:M)**: Tracks how the expense is distributed among participants. Each split records the exact `amountOwed`.
6. **`Group` ↔ `Settlement` (1:N)**: Ledger settlements recorded to balance out debts.
7. **`User` (Payer) ↔ `Settlement` ↔ `User` (Receiver)**: Settlement logs relate back to a payer (`paidById`) and a payee (`paidToId`).

---

## 2. Project Architecture & File Structure

The project runs on **Next.js (App Router)** utilizing TypeScript/JavaScript client and server components.

```
├── app
│   ├── api
│   │   ├── dashboard/sync       # Endpoint for background polling and manual refresh
│   │   ├── gmail/watch          # API to register Gmail webhook push alerts
│   │   ├── gmail/unwatch        # API to disable Gmail webhook alerts
│   │   ├── splitwise
│   │   │   ├── expenses         # Endpoint to log group bills & generate splits
│   │   │   ├── groups           # Endpoint to fetch/create groups
│   │   │   │   └── [groupId]    # Endpoint fetching group timeline & optimized debts
│   │   │   ├── invites          # Endpoint fetching/sending/patching invitations
│   │   │   ├── join             # Endpoint to join a group via inviteCode
│   │   │   └── settle           # Endpoint logging payback settlements
│   │   ├── transactions         # Personal manual transactions CRUD APIs
│   │   └── webhooks/gmail       # Pub/Sub target resolving bank alerts with local LLM
│   ├── dashboard                # Personal finance workspace layout
│   │   ├── DashboardClient.jsx   # Hero stats split, manual forms, lists
│   │   └── page.jsx              # SSR wrapper querying user data
│   ├── onboarding               # Modal dialog capturing consent and initial balance
│   │   └── OnboardingModal.jsx
│   ├── splitwise                # Collaborative finance workspace
│   │   ├── [groupId]            # Group details dashboard (Expenses/Balances tabs)
│   │   └── page.jsx              # Group index dashboard (invite bell, join code)
│   ├── ThemeProvider.jsx        # Handles system dark/light variants
│   ├── globals.css              # Custom themes and Tailwind configuration
│   ├── layout.jsx               # Global Next.js wrapper containing Clerk Auth
│   └── page.jsx                 # Landing page
├── components
│   └── ExpenseChart.jsx         # Custom Apple Screen Time Recharts component
├── lib
│   ├── aggregateTransactions.js  # Helper sorting data into days/weeks/months
│   ├── calculateGroupBalances.js # Minimizes group debts using greedy algorithm
│   ├── getGoogleToken.js         # Clerk helper obtaining OAuth session keys
│   ├── parseEmailTransaction.js  # Determines fields from emails via local Ollama
│   ├── prisma.js                 # Shared PrismaClient initialization adapter
│   └── supabase.js               # Browser-safe Supabase connection helper
```

---

## 3. Comprehensive Feature Implementation Details

### A. Intelligent Bank Alert Parser (LLM Pipeline)
*   **Gmail Integration**: Registers the user's account for transaction triggers. Google Pub/Sub publishes a message to `/api/webhooks/gmail` on new inbox alerts.
*   **Ollama AI Extraction**: The alert body text is fetched, sanitized, and fed to a local **Ollama** model running `phi3`. Enforces a strict schema:
    ```json
    {
      "amount": 100.00,
      "type": "DEBIT",
      "merchant": "Swiggy",
      "category": "Food & Dining",
      "balanceAfterTransaction": 609.38
    }
    ```
*   **Deduplication & Concurrency Guards**:
    1.  Uses Gmail's unique `Message ID` as the primary key (`id`) for personal transactions. Webhook retries trying to write the same ID are skipped.
    2.  Compares `BigInt` watermarks (`lastHistoryId`) to discard duplicate concurrent webhook threads.
*   **Dynamic Balance Tracking**: Updates the user's `currentBalance` in real time. If the email contains a remaining balance (`balanceAfterTransaction`), the user's balance is updated to match. If omitted, it is scaled dynamically (decremented on DEBIT, incremented on CREDIT).

### B. Apple Screen Time Expense Chart
*   **Recharts UI**: Styled with green bars (`#10b981`), light gray backgrounds, dynamic Cartesian grids, and responsive scaling.
*   **View Filters**: Supports switching between **Day** (Mon-Sun), **Week** (Week 1-4), and **Month** (Month 1-12).
*   **Time Travel Slider**: Offsets charts up to 4 time periods into the past.
*   **Interactive Hover Label**: Renders an SVG green pill showing the exact cost (`₹58`) sitting perfectly aligned directly above the bar on mouse hover. Uses refs to maintain state, avoiding animation redraws or flickering.

### C. Personal Dashboard Sync
*   **Interactive Sync Button**: A navbar trigger showing loading state when syncing.
*   **Background Polling**: An auto-refresh `useEffect` polling `/api/dashboard/sync` every 5 seconds to keep balances and charts updated.
*   **Dual-Stack Hero Grid**: Splits the hero section in half (left column stacks current balance, spent today, and gained today; right column contains the Recharts component).

### D. Collaborative Splitwise-Style Bill Splitting
*   **Unique Group Slugs**: Automatically converts group names into readable slugs (e.g. `monthly-june`) which act as the dynamic URL parameter for clean navigation.
*   **Splitting Strategies**: Supports dividing expenses equally among **all** group members, or **selected** members using inline checkboxes.
*   **Debt Simplification Algorithm**: Aggregates all group bills and settlements, calculates the net balance for each member, and runs a greedy transaction minimizer to output the optimized list of debts.
*   **Invite Lifecycle**: Invites registered users via email to display invitations under the notification bell. Generates copyable invite codes/links for unregistered users, which can be pasted into the "Join Group" box on signup.
*   **Settle Up Ledger**: Records repayment logs without affecting personal cash/bank balances. The Settle Up modal automatically populates the payee and the amount based on active debt relationships when selected.
