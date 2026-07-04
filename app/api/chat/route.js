import { auth } from "@clerk/nextjs/server";
import { streamText } from "ai";
import { createGroq } from "@ai-sdk/groq";
import { prisma } from "@/lib/prisma";

// Create Groq provider instance
const groq = createGroq({
  apiKey: process.env.GROQ_API_KEY,
});

export async function POST(req) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return new Response("Unauthorized", { status: 401 });
    }

    const { messages, currentPath } = await req.json();

    // 1. Fetch User Context
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { currentBalance: true },
    });

    // 2. Fetch Recent Transactions
    const recentTransactions = await prisma.transaction.findMany({
      where: { userId },
      orderBy: { timestamp: "desc" },
      take: 10,
    });

    // 3. Fetch Group Context (Splitwise)
    const memberships = await prisma.groupMember.findMany({
      where: { userId, inviteStatus: "ACCEPTED" },
      include: {
        group: {
          include: {
            members: {
              include: { user: { select: { id: true, email: true } } }
            },
            sharedExpenses: {
              include: { splits: true },
              orderBy: { date: "desc" },
              take: 5
            },
            settlements: {
              orderBy: { date: "desc" },
              take: 5
            }
          }
        }
      }
    });

    // Format Context for LLM
    let contextStr = `
### User Context
- Current Personal Balance: ₹${user?.currentBalance?.toFixed(2) || "0.00"}
- Current Viewing Page Path: ${currentPath || "/"}

### Recent Personal Transactions (Last 10)
${recentTransactions.length > 0 
  ? recentTransactions.map(t => `- [${t.date || t.timestamp?.toISOString().split('T')[0]}] ${t.type} ₹${t.amount} at ${t.merchant || t.category}`).join("\n")
  : "No recent transactions found."
}

### Group & Splitwise Context
`;

    if (memberships.length > 0) {
      memberships.forEach(m => {
        const g = m.group;
        contextStr += `\n**Group: ${g.name} (${g.category})**\n`;
        contextStr += `- Members: ${g.members.map(mem => mem.userId === userId ? "You" : mem.user.email).join(", ")}\n`;
        contextStr += `- Recent Expenses: ${g.sharedExpenses.length > 0 ? g.sharedExpenses.map(e => `₹${e.totalAmount} for ${e.description}`).join("; ") : "None"}\n`;
      });
    } else {
      contextStr += "No active group memberships.\n";
    }

    const systemPrompt = `You are LAXMI, an expert, context-aware financial advisor AI. 
Your goal is to provide insightful, actionable, and friendly financial advice based on the user's data.

Here is the user's live database context:
${contextStr}

INSTRUCTIONS:
1. When providing advice, focus tightly on the provided context. If the user asks about their recent spending, reference the transactions provided.
2. If the user is viewing a specific page (e.g., viewing '/splitwise'), prioritize talking about their group splits, debts, and settlements. If they are on '/dashboard', focus on personal spending and balance.
3. Keep responses concise, helpful, and formatted beautifully using markdown (bolding, lists).
4. Do NOT make up transaction data. Only reference the data provided in the context above.
5. You must use ₹ (INR) for all currency representations.
`;

    // The client may send messages with "parts" instead of "content" in new SDK versions.
    // Map them to the standard CoreMessage format.
    const formattedMessages = messages.map(msg => ({
      role: msg.role,
      content: msg.content || (msg.parts ? msg.parts.map(p => p.text).join("") : "")
    }));

    // Stream the response using the groq provider
    const result = await streamText({
      model: groq("llama-3.3-70b-versatile"),
      system: systemPrompt,
      messages: formattedMessages,
      maxTokens: 1024,
      temperature: 0.7,
    });

    return result.toUIMessageStreamResponse();
  } catch (error) {
    console.error("[CHAT_API_ERROR]", error);
    return new Response(JSON.stringify({ error: "Failed to generate response" }), { status: 500 });
  }
}
