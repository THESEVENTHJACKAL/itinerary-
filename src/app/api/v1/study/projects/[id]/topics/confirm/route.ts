import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { ConfirmTopicsSchema } from '@/lib/study/schemas';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id: projectId } = await context.params;

  try {
    const body: unknown = await request.json();
    const parsed = ConfirmTopicsSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid topics confirmation payload.', {
        issues: parsed.error.flatten(),
      });
    }

    if (parsed.data.delete_ids && parsed.data.delete_ids.length > 0) {
      await supabase
        .from('study_topics')
        .delete()
        .eq('study_project_id', projectId)
        .eq('user_id', user.id)
        .in('id', parsed.data.delete_ids);
    }

    for (let i = 0; i < parsed.data.topics.length; i++) {
      const t = parsed.data.topics[i]!;
      await supabase
        .from('study_topics')
        .update({
          title: t.title,
          subject: t.subject ?? null,
          estimated_duration_minutes: t.estimated_duration_minutes,
          priority: t.priority,
          confidence_level: t.confidence_level ?? null,
          is_user_confirmed: t.is_user_confirmed,
          sort_order: t.sort_order ?? i,
        })
        .eq('id', t.id)
        .eq('study_project_id', projectId)
        .eq('user_id', user.id);
    }

    const { data: topics } = await supabase
      .from('study_topics')
      .select('*')
      .eq('study_project_id', projectId)
      .eq('user_id', user.id)
      .order('sort_order', { ascending: true });

    return apiOk({ topics: topics ?? [] });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error confirming topics.');
  }
}
