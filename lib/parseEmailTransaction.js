import { convert as htmlToText } from 'html-to-text';

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Decode a base64url or standard base64 string to a UTF-8 string.
 */
function decodeBase64(encoded) {
  if (!encoded) return '';
  const standard = encoded.replace(/-/g, '+').replace(/_/g, '/');
  try {
    return Buffer.from(standard, 'base64').toString('utf8');
  } catch {
    return '';
  }
}

/**
 * Walk the Gmail message payload tree and extract all text/plain and
 * text/html MIME parts, returning the best available plain text.
 */
function extractBodyText(payload) {
  if (!payload) return '';

  const plainParts = [];
  const htmlParts = [];

  function walk(part) {
    if (!part) return;
    const mime = part.mimeType ?? '';

    if (mime === 'text/plain' && part.body?.data) {
      plainParts.push(decodeBase64(part.body.data));
    } else if (mime === 'text/html' && part.body?.data) {
      htmlParts.push(decodeBase64(part.body.data));
    }

    if (Array.isArray(part.parts)) {
      part.parts.forEach(walk);
    }
  }

  walk(payload);

  if (plainParts.length > 0) return plainParts.join('\n');
  if (htmlParts.length > 0) {
    return htmlToText(htmlParts.join('\n'), {
      wordwrap: false,
      selectors: [
        { selector: 'a', options: { ignoreHref: true } },
        { selector: 'img', format: 'skip' },
      ],
    });
  }

  return decodeBase64(payload.body?.data ?? '');
}

// ── Date Parser ───────────────────────────────────────────────────────────────
function parseDateFromHeaders(headers) {
  const dateHeader = headers?.find((h) => h.name?.toLowerCase() === 'date');
  if (dateHeader?.value) {
    const parsed = new Date(dateHeader.value);
    if (!isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return null;
}

// ── Bank Keyword Filter ───────────────────────────────────────────────────────
function matchesBankKeywords(text, bankKeywords) {
  if (!bankKeywords || bankKeywords.length === 0) return true;
  const lower = text.toLowerCase();
  return bankKeywords.some((kw) => lower.includes(kw.toLowerCase().trim()));
}

// ── Specific Bank Parsers ─────────────────────────────────────────────────────

// ── Specific Bank & Fallback LLM Parser ───────────────────────────────────────

/**
 * Parse a raw Gmail message object into a structured transaction using local Ollama (Phi3).
 *
 * @param {object} gmailMessage - Full message from users.messages.get (format: 'full')
 * @param {string[]} bankKeywords - User's configured bank filter keywords
 * @returns {Promise<{ ok: boolean, transaction?: object, reason?: string }>}
 */
export async function parseEmailTransaction(gmailMessage, bankKeywords = []) {
  try {
    const { payload, internalDate } = gmailMessage;
    if (!payload) return { ok: false, reason: 'No message payload' };

    const headers = payload.headers ?? [];
    const subject = headers.find((h) => h.name === 'Subject')?.value ?? '';
    const from = headers.find((h) => h.name === 'From')?.value ?? '';
    const bodyText = extractBodyText(payload);
    const fullText = `Subject: ${subject}\nFrom: ${from}\nBody:\n${bodyText}`;

    // ── 1. Bank Keyword Gate ──────────────────────────────────────────────────
    if (!matchesBankKeywords(fullText, bankKeywords)) {
      return { ok: false, reason: `Email did not match any bank keyword: [${bankKeywords.join(', ')}]` };
    }

    // ── 2. Construct Prompt for Ollama ────────────────────────────────────────
    const systemPrompt = `You are a precise, deterministic financial parsing automation agent.
Process the raw email message body text and output a valid JSON structure.
You must NOT output markdown wrapping (do NOT use \`\`\`json or \`\`\`), conversational text, comments, or explanations. Output ONLY the raw JSON.

Understand DEBIT vs CREDIT from the email recipient's (account owner's) perspective:
- Always select "DEBIT" when the user spends, pays, is charged, purchases, or sends money to any merchant, store, or service (e.g., paying Swiggy/Zomato for food, paying Uber/Ola for rides, shopping on Amazon/Flipkart, paying utility bills).
- Only select "CREDIT" when the user's account receives money, gets a salary credit, a deposit, a refund, or cashback.

The output JSON structure MUST strictly conform to the following schema:
{
  "amount": 0.0,
  "type": "DEBIT",
  "merchant": "Name of store, vendor, website, or bank (e.g., Swiggy, Uber, Amazon, Netflix)",
  "senderOrReceiver": "Name of person or entity receiving or sending the funds",
  "category": "Food & Dining",
  "balanceAfterTransaction": 12500.50
}

Instructions for balanceAfterTransaction:
- Look for markers like "Available Balance", "Total Available Balance", "Balance is", "New Balance", "Bal", "closing balance", etc.
- Extract the exact numeric balance value written in the text.
- CRITICAL: Extract this number verbatim. Do NOT perform any arithmetic, additions, or subtractions. The balance printed in bank alerts is ALREADY the post-transaction balance. For example, if the text says "Total Available Balance INR 609.38", you MUST output 609.38. Never calculate 609.38 - 100 or anything similar.
- If no remaining/available balance is mentioned, you MUST set "balanceAfterTransaction": null.

JSON Formatting Rules:
- All string values must be short, clean, and concise names or categories.
- Do NOT output explanations, comments, notes, or placeholders (like "(replace with actual)" or "inferred from context") inside the JSON.
- Output ONLY the final JSON object, with no conversational text or markdown packaging.

Categorization rules:
- "Food & Dining": Swiggy, Zomato, restaurants, cafes, food orders.
- "Shopping": Amazon, Flipkart, retail shops, store purchases, apparel, eCommerce.
- "Utilities": Bills, recharge, electricity, water, gas, broadband.
- "Travel": Uber, Ola, taxi, metro, flights, train booking.
- "Entertainment": Netflix, Spotify, movies, subscriptions, gaming.
- "Uncategorized": Anything else.

Example:
If input is: "An amount of INR 100.00 has been DEBITED to SWIGGY with UPI Ref No 123456789. Total Available Balance INR 609.38."
The output JSON must be exactly:
{
  "amount": 100.0,
  "type": "DEBIT",
  "merchant": "Swiggy",
  "senderOrReceiver": "Swiggy",
  "category": "Food & Dining",
  "balanceAfterTransaction": 609.38
}

Raw Email Text:
${fullText}`;

    // ── 3. Call Ollama API ────────────────────────────────────────────────────
    const ollamaUrl = process.env.OLLAMA_API_URL || 'http://localhost:11434/api/generate';
    console.log(`[parseEmailTransaction] Calling Ollama at: ${ollamaUrl}`);

    const response = await fetch(ollamaUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'phi3',
        prompt: systemPrompt,
        stream: false,
        format: 'json',
      }),
    });

    if (!response.ok) {
      return { ok: false, reason: `Ollama API returned HTTP status ${response.status}` };
    }

    const resJson = await response.json();
    const modelOutput = resJson.response;
    console.log(`[parseEmailTransaction] Raw Ollama response:`, modelOutput);

    if (!modelOutput) {
      return { ok: false, reason: 'Ollama API returned an empty response text' };
    }

    // ── 4. Parse & Enforce JSON Format Defensively ────────────────────────────
    let extracted;
    try {
      extracted = JSON.parse(modelOutput.trim());
    } catch (parseErr) {
      console.error('[parseEmailTransaction] JSON parse error on model output:', modelOutput);
      return { ok: false, reason: `Failed to parse Ollama JSON response: ${parseErr.message}` };
    }

    // Validate amount
    const amount = parseFloat(extracted.amount);
    if (isNaN(amount) || amount <= 0) {
      return { ok: false, reason: `Invalid amount extracted: ${extracted.amount}` };
    }

    // Normalise type & category
    const type = (extracted.type || 'DEBIT').toUpperCase() === 'CREDIT' ? 'CREDIT' : 'DEBIT';
    
    const allowedCategories = ['Food & Dining', 'Shopping', 'Utilities', 'Travel', 'Entertainment', 'Uncategorized'];
    let category = extracted.category || 'Uncategorized';
    if (!allowedCategories.includes(category)) {
      // Simple correction lookup
      const found = allowedCategories.find(c => c.toLowerCase() === category.toLowerCase());
      category = found || 'Uncategorized';
    }

    const merchant = extracted.merchant || 'Unknown';
    const senderOrReceiver = extracted.senderOrReceiver || 'Unknown';
    
    // Parse balance after transaction
    let balanceAfterTransaction = null;
    if (extracted.balanceAfterTransaction !== undefined && extracted.balanceAfterTransaction !== null) {
      const parsedBalance = parseFloat(extracted.balanceAfterTransaction);
      if (!isNaN(parsedBalance)) {
        balanceAfterTransaction = parsedBalance;
      }
    }

    // Resolve date
    const date = parseDateFromHeaders(headers)
      || (internalDate ? new Date(parseInt(internalDate, 10)).toISOString() : new Date().toISOString());

    return {
      ok: true,
      transaction: {
        amount,
        type,
        merchant,
        senderOrReceiver,
        category,
        balanceAfterTransaction,
        date,
        subject,
        raw_snippet: bodyText.slice(0, 500),
      },
    };
  } catch (err) {
    console.error('[parseEmailTransaction] Exception:', err);
    return { ok: false, reason: `Parse exception: ${err.message}` };
  }
}
