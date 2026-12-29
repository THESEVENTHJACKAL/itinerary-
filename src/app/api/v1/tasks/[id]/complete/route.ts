import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { CompleteTaskSchema } from '@/lib/validation/schemas';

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
    const parsed = CompleteTaskSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid task completion payload.');
    }

    const completed = parsed.data.completed;
    const { data: updated, error } = await supabase
      .from('tasks')
      .update({
        status: completed ? 'completed' : 'todo',
        completed_at: completed ? new Date().toISOString() : null,
      })
      .eq('id', id)
      .eq('user_id', user.id)
      .select('*, subtasks(*)')
      .maybeSingle();

    if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to update task status.');
    if (!updated) return apiError(404, 'NOT_FOUND', 'Task not found.');
    return apiOk({ task: updated });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error completing task.');
  }
}
