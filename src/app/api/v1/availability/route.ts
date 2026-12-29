import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  const [rulesRes, excRes] = await Promise.all([
    supabase
      .from('availability_rules')
      .select('*')
      .eq('user_id', user.id)
      .order('day_of_week', { ascending: true })
      .order('start_time', { ascending: true }),
    supabase
      .from('availability_exceptions')
      .select('*')
      .eq('user_id', user.id)
      .gte('end_at', new Date().toISOString())
      .order('start_at', { ascending: true })
      .limit(100),
  ]);

  if (rulesRes.error || excRes.error) {
    return apiError(500, 'INTERNAL_ERROR', 'Failed to load availability.');
  }

  return apiOk({
    rules: rulesRes.data ?? [],
    exceptions: excRes.data ?? [],
  });
}
