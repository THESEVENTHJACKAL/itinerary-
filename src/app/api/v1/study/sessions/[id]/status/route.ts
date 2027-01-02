import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { UpdateStudySessionStatusSchema } from '@/lib/study/schemas';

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
    const parsed = UpdateStudySessionStatusSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid study session status payload.');
    }

    const completedAt = parsed.data.status === 'completed' ? new Date().toISOString() : null;
    const { data: session, error } = await supabase
      .from('study_sessions')
      .update({
        status: parsed.data.status,
        actual_duration_minutes: parsed.data.actual_duration_minutes ?? null,
        completed_at: completedAt,
      })
      .eq('id', id)
      .eq('user_id', user.id)
      .select('*')
      .maybeSingle();

    if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to update study session.');
    if (!session) return apiError(404, 'NOT_FOUND', 'Study session not found.');

    // Sync linked itinerary activity if present
    if (session.activity_id) {
      const activityStatus =
        parsed.data.status === 'completed'
          ? 'completed'
          : parsed.data.status === 'missed'
            ? 'skipped'
            : parsed.data.status;
      await supabase
        .from('activities')
        .update({
          status: activityStatus,
          completed_at: completedAt,
          actual_duration_minutes: parsed.data.actual_duration_minutes ?? null,
        })
        .eq('id', session.activity_id)
        .eq('user_id', user.id);
    }

    return apiOk({ session });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error updating study session.');
  }
}
