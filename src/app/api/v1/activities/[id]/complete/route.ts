import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { cancelActivityReminders } from '@/lib/notifications/service';
import { CompleteActivitySchema } from '@/lib/validation/schemas';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await context.params;

  try {
    const body: unknown = await request.json();
    const parsed = CompleteActivitySchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid completion payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const { status, actual_duration_minutes, occurrence_start_at } = parsed.data;
    const completedAt = status === 'completed' ? new Date().toISOString() : null;
    const missedAt = status === 'skipped' ? new Date().toISOString() : null;

    if (occurrence_start_at) {
      const { data, error } = await supabase
        .from('activity_exceptions')
        .upsert(
          {
            user_id: user.id,
            activity_id: id,
            original_start_at: occurrence_start_at,
            exception_kind: 'override',
            override_status: status,
            actual_duration_minutes: actual_duration_minutes ?? null,
            completed_at: completedAt,
          },
          { onConflict: 'activity_id,original_start_at' },
        )
        .select('*')
        .single();

      if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to update occurrence status.');
      return apiOk({ exception: data });
    }

    const { data: updated, error } = await supabase
      .from('activities')
      .update({
        status,
        actual_duration_minutes: actual_duration_minutes ?? null,
        completed_at: completedAt,
        missed_at: missedAt,
      })
      .eq('id', id)
      .eq('user_id', user.id)
      .select('*')
      .maybeSingle();

    if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to update activity status.');
    if (!updated) return apiError(404, 'NOT_FOUND', 'Activity not found.');

    if (status === 'completed' || status === 'skipped') {
      await cancelActivityReminders(user.id, id);
    }

    // Sync linked task status when activity is completed/reopened
    if (updated.task_id) {
      await supabase
        .from('tasks')
        .update({
          status: status === 'completed' ? 'completed' : 'scheduled',
          completed_at: status === 'completed' ? completedAt : null,
        })
        .eq('id', updated.task_id)
        .eq('user_id', user.id);
    }

    return apiOk({ activity: updated });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error updating activity.');
  }
}
