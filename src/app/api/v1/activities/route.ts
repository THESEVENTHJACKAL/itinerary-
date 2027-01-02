import { requireUser } from '@/lib/api/auth';
import { checkIdempotency } from '@/lib/api/idempotency';
import { apiError, apiOk } from '@/lib/api/response';
import { syncActivityReminder } from '@/lib/notifications/service';
import { detectConflicts } from '@/lib/scheduling/conflicts';
import { loadSchedulingContext } from '@/lib/scheduling/loader';
import { buildRRule } from '@/lib/scheduling/recurrence';
import { CreateActivitySchema } from '@/lib/validation/schemas';

export async function GET(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  const { searchParams } = new URL(request.url);
  const from = searchParams.get('from');
  const to = searchParams.get('to');

  let query = supabase
    .from('activities')
    .select('*')
    .eq('user_id', user.id)
    .order('start_at', { ascending: true })
    .limit(200);

  if (from) query = query.gte('end_at', from);
  if (to) query = query.lte('start_at', to);

  const { data, error } = await query;
  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to list activities.');
  return apiOk({ activities: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  try {
    const rawBody: unknown = await request.json();
    const idem = await checkIdempotency(request, user.id, rawBody);
    if (idem.replayResponse) return idem.replayResponse;

    const parsed = CreateActivitySchema.safeParse(rawBody);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid activity payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const { recurrence, ...fields } = parsed.data;
    const { data: profile } = await supabase
      .from('profiles')
      .select('timezone')
      .eq('id', user.id)
      .maybeSingle();
    const timezone = (profile?.timezone as string | undefined) ?? 'UTC';

    const { data: activity, error } = await supabase
      .from('activities')
      .insert({
        ...fields,
        user_id: user.id,
        timezone,
        status: 'planned',
        source: 'manual',
      })
      .select('*')
      .single();

    if (error || !activity) {
      return apiError(500, 'INTERNAL_ERROR', 'Failed to create activity.');
    }

    if (recurrence) {
      const rrule = buildRRule(recurrence);
      const { error: recError } = await supabase.from('recurrence_rules').insert({
        user_id: user.id,
        activity_id: activity.id,
        frequency: recurrence.frequency,
        interval: recurrence.interval,
        days_of_week: recurrence.days_of_week ?? null,
        rrule,
        timezone,
        ends_at: recurrence.ends_at ?? null,
        occurrence_count: recurrence.occurrence_count ?? null,
      });
      if (recError) {
        await supabase.from('activities').delete().eq('id', activity.id).eq('user_id', user.id);
        return apiError(500, 'INTERNAL_ERROR', 'Failed to create recurrence rule.');
      }
    }

    if (fields.task_id) {
      await supabase
        .from('tasks')
        .update({ status: 'scheduled' })
        .eq('id', fields.task_id)
        .eq('user_id', user.id)
        .eq('status', 'todo');
    }

    // Compute conflict warnings around the created slot
    const startMs = Date.parse(activity.start_at as string) - 86_400_000;
    const endMs = Date.parse(activity.end_at as string) + 86_400_000;
    const ctx = await loadSchedulingContext(supabase, user.id, startMs, endMs);
    const conflicts = detectConflicts(
      {
        start_at: activity.start_at as string,
        end_at: activity.end_at as string,
        allow_overlap: activity.allow_overlap as boolean,
        prep_buffer_minutes: activity.prep_buffer_minutes as number,
        exclude_activity_id: activity.id as string,
      },
      ctx.expandedActivities,
      { defaultBufferMinutes: ctx.prefs.default_buffer_minutes },
    );

    await syncActivityReminder({
      userId: user.id,
      activityId: activity.id as string,
      title: activity.title as string,
      startAtIso: activity.start_at as string,
      reminderLeadMinutes: activity.reminder_lead_minutes as number | null | undefined,
    });

    const payload = { activity, conflicts };
    if (idem.save) await idem.save(201, payload);
    return apiOk(payload, 201);
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error creating activity.');
  }
}
