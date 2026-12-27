import { createClient as createSupabaseClient } from '@supabase/supabase-js';

/**
 * Elevated service-role Supabase client.
 * SERVER ONLY: never import this file from Client Components.
 * Use strictly for background workers, storage deletion during account purge,
 * and internal system operations. Normal user requests must use server.ts (RLS).
 */
export function createAdminClient() {
  if (typeof window !== 'undefined') {
    throw new Error('createAdminClient() must never be called in the browser.');
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }

  return createSupabaseClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
