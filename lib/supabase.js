import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// ── Browser / Client-side ─────────────────────────────────────────────────────
// Uses anon key. Safe to expose. Powers Realtime subscriptions.
// Call once per session; memo-ised via module singleton.
let _browserClient;
export function getSupabaseBrowserClient() {
  if (_browserClient) return _browserClient;
  _browserClient = createClient(supabaseUrl, supabaseAnonKey, {
    realtime: { params: { eventsPerSecond: 10 } },
  });
  return _browserClient;
}

// ── Server / Admin ────────────────────────────────────────────────────────────
// Uses service-role key. NEVER import this in client components.
// Bypasses Supabase RLS — use only in Route Handlers / Server Actions.
export function getSupabaseAdminClient() {
  return createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
