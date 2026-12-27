import { apiError, apiOk } from '@/lib/api/response';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return apiError(401, 'UNAUTHORIZED', 'Authentication required.');
    }

    const [profileRes, prefsRes, notifPrefsRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).single(),
      supabase.from('user_preferences').select('*').eq('user_id', user.id).single(),
      supabase.from('notification_preferences').select('*').eq('user_id', user.id).single(),
    ]);

    if (profileRes.error) {
      return apiError(500, 'INTERNAL_ERROR', 'Failed to load profile.');
    }

    return apiOk({
      profile: profileRes.data,
      preferences: prefsRes.data ?? null,
      notification_preferences: notifPrefsRes.data ?? null,
    });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error loading account.');
  }
}
