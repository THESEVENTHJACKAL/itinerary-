import { createClient } from '@/lib/supabase/server';
import { apiError } from './response';
import type { User } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

export type AuthResult =
  | { ok: true; supabase: SupabaseClient; user: User }
  | { ok: false; response: Response };

export async function requireUser(): Promise<AuthResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      ok: false,
      response: apiError(401, 'UNAUTHORIZED', 'Authentication required.'),
    };
  }

  return { ok: true, supabase, user };
}
