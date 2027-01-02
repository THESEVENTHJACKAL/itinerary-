import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { computeProgressSummary } from '@/lib/progress/summary';

export async function GET(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  const { searchParams } = new URL(request.url);
  const range = searchParams.get('range') ?? 'week';
  const dateParam = searchParams.get('date');

  const anchor = dateParam ? new Date(`${dateParam}T00:00:00.000Z`) : new Date();
  const start = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), anchor.getUTCDate()));

  if (range === 'week') {
    const dow = start.getUTCDay();
    start.setUTCDate(start.getUTCDate() - (dow === 0 ? 6 : dow - 1));
  } else if (range === 'month') {
    start.setUTCDate(1);
  }

  const end = new Date(start);
  if (range === 'day') end.setUTCDate(end.getUTCDate() + 1);
  else if (range === 'month') end.setUTCMonth(end.getUTCMonth() + 1);
  else end.setUTCDate(end.getUTCDate() + 7);

  const fromIso = start.toISOString();
  const toIso = end.toISOString();

  const [actsRes, tasksRes, sessionsRes, topicsRes] = await Promise.all([
    supabase
      .from('activities')
      .select('start_at, end_at, status, actual_duration_minutes')
      .eq('user_id', user.id)
      .gte('start_at', fromIso)
      .lt('start_at', toIso),
    supabase.from('tasks').select('status').eq('user_id', user.id),
    supabase
      .from('study_sessions')
      .select('status')
      .eq('user_id', user.id)
      .gte('start_at', fromIso)
      .lt('start_at', toIso),
    supabase.from('study_topics').select('status').eq('user_id', user.id),
  ]);

  if (actsRes.error || tasksRes.error || sessionsRes.error || topicsRes.error) {
    return apiError(500, 'INTERNAL_ERROR', 'Failed to compute progress summary.');
  }

  const summary = computeProgressSummary({
    activities: actsRes.data ?? [],
    tasks: tasksRes.data ?? [],
    studySessions: sessionsRes.data ?? [],
    studyTopics: topicsRes.data ?? [],
  });

  return apiOk({
    range,
    window: { from: fromIso, to: toIso },
    summary,
  });
}
