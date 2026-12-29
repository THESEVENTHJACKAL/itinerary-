import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { UpdateTaskSchema } from '@/lib/validation/schemas';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await context.params;

  const { data, error } = await supabase
    .from('tasks')
    .select('*, subtasks(*)')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to load task.');
  if (!data) return apiError(404, 'NOT_FOUND', 'Task not found.');
  return apiOk({ task: data });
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
    const parsed = UpdateTaskSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid task update payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const { expected_version, ...fields } = parsed.data;
    const { data: current, error: fetchErr } = await supabase
      .from('tasks')
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (fetchErr) return apiError(500, 'INTERNAL_ERROR', 'Failed to load task.');
    if (!current) return apiError(404, 'NOT_FOUND', 'Task not found.');

    if (expected_version !== undefined && current.version !== expected_version) {
      return apiError(
        409,
        'VERSION_CONFLICT',
        'This task was modified elsewhere. Please reload and try again.',
        { current },
      );
    }

    const { data: updated, error } = await supabase
      .from('tasks')
      .update(fields)
      .eq('id', id)
      .eq('user_id', user.id)
      .select('*, subtasks(*)')
      .single();

    if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to update task.');
    return apiOk({ task: updated });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error updating task.');
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await context.params;

  const { error } = await supabase
    .from('tasks')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);

  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to delete task.');
  return apiOk({ deleted: true });
}
