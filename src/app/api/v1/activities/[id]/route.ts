import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { cancelActivityReminders, syncActivityReminder } from '@/lib/notifications/service';
import { UpdateActivitySchema } from '@/lib/validation/schemas';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await context.params;

  const { data, error } = await supabase
    .from('activities')
    .select('*, recurrence_rules(*)')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to load activity.');
  if (!data) return apiError(404, 'NOT_FOUND', 'Activity not found.');
  return apiOk({ activity: data });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await context.params;

  try {
    const body: unknown = await request.json();
    const parsed = UpdateActivitySchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid activity update payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const { expected_version, scope, occurrence_start_at, ...fields } = parsed.data;

    // Fetch current row for ownership, version & interval sanity check
    const { data: current, error: fetchError } = await supabase
      .from('activities')
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (fetchError) return apiError(500, 'INTERNAL_ERROR', 'Failed to load activity.');
    if (!current) return apiError(404, 'NOT_FOUND', 'Activity not found.');

    if (expected_version !== undefined && current.version !== expected_version) {
      return apiError(
        409,
        'VERSION_CONFLICT',
        'This activity was modified elsewhere. Please reload and try again.',
        { current },
      );
    }

    if (scope === 'this_only' && occurrence_start_at) {
      const { data: exc, error: excErr } = await supabase
        .from('activity_exceptions')
        .upsert(
          {
            user_id: user.id,
            activity_id: id,
            original_start_at: occurrence_start_at,
            exception_kind: 'override',
            override_title: fields.title ?? null,
            override_start_at: fields.start_at ?? null,
            override_end_at: fields.end_at ?? null,
            override_status: fields.status ?? null,
            override_notes: fields.description ?? null,
          },
          { onConflict: 'activity_id,original_start_at' },
        )
        .select('*')
        .single();

      if (excErr) return apiError(500, 'INTERNAL_ERROR', 'Failed to override occurrence.');
      return apiOk({ exception: exc });
    }

    const effectiveStart = fields.start_at ?? (current.start_at as string);
    const effectiveEnd = fields.end_at ?? (current.end_at as string);
    if (Date.parse(effectiveEnd) <= Date.parse(effectiveStart)) {
      return apiError(400, 'VALIDATION_ERROR', 'end_at must be after start_at.');
    }

    const { data: updated, error: updErr } = await supabase
      .from('activities')
      .update(fields)
      .eq('id', id)
      .eq('user_id', user.id)
      .select('*')
      .single();

    if (updErr) return apiError(500, 'INTERNAL_ERROR', 'Failed to update activity.');
    await syncActivityReminder({
      userId: user.id,
      activityId: updated.id as string,
      title: updated.title as string,
      startAtIso: updated.start_at as string,
      reminderLeadMinutes: updated.reminder_lead_minutes as number | null | undefined,
    });
    return apiOk({ activity: updated });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error updating activity.');
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await context.params;

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get('scope') ?? 'series';
  const occurrenceStart = searchParams.get('occurrenceStart');

  if (scope === 'this_only' && occurrenceStart) {
    const { error } = await supabase.from('activity_exceptions').upsert(
      {
        user_id: user.id,
        activity_id: id,
        original_start_at: occurrenceStart,
        exception_kind: 'cancelled',
      },
      { onConflict: 'activity_id,original_start_at' },
    );
    if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to cancel occurrence.');
    return apiOk({ deleted: true, scope: 'this_only' });
  }

  await cancelActivityReminders(user.id, id);

  const { error } = await supabase
    .from('activities')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);

  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to delete activity.');
  return apiOk({ deleted: true, scope: 'series' });
}
