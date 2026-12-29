import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { CreateSubtaskSchema, UpdateSubtaskSchema } from '@/lib/validation/schemas';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id: taskId } = await context.params;

  try {
    const body: unknown = await request.json();
    const parsed = CreateSubtaskSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid subtask payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const { data, error } = await supabase
      .from('subtasks')
      .insert({
        task_id: taskId,
        user_id: user.id,
        title: parsed.data.title,
        sort_order: parsed.data.sort_order ?? 0,
      })
      .select('*')
      .single();

    if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to create subtask.');
    return apiOk({ subtask: data }, 201);
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error creating subtask.');
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id: taskId } = await context.params;

  try {
    const body = (await request.json()) as { subtask_id?: string } & Record<string, unknown>;
    if (!body.subtask_id) {
      return apiError(400, 'VALIDATION_ERROR', 'subtask_id is required.');
    }

    const parsed = UpdateSubtaskSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid subtask update payload.');
    }

    const { data, error } = await supabase
      .from('subtasks')
      .update(parsed.data)
      .eq('id', body.subtask_id)
      .eq('task_id', taskId)
      .eq('user_id', user.id)
      .select('*')
      .maybeSingle();

    if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to update subtask.');
    if (!data) return apiError(404, 'NOT_FOUND', 'Subtask not found.');
    return apiOk({ subtask: data });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error updating subtask.');
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id: taskId } = await context.params;

  const { searchParams } = new URL(request.url);
  const subtaskId = searchParams.get('subtaskId');
  if (!subtaskId) {
    return apiError(400, 'VALIDATION_ERROR', 'subtaskId query param is required.');
  }

  const { error } = await supabase
    .from('subtasks')
    .delete()
    .eq('id', subtaskId)
    .eq('task_id', taskId)
    .eq('user_id', user.id);

  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to delete subtask.');
  return apiOk({ deleted: true });
}
