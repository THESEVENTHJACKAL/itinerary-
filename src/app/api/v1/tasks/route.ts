import { requireUser } from '@/lib/api/auth';
import { checkIdempotency } from '@/lib/api/idempotency';
import { apiError, apiOk } from '@/lib/api/response';
import { CreateTaskSchema } from '@/lib/validation/schemas';

export async function GET(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status');
  const priority = searchParams.get('priority');
  const category = searchParams.get('category');
  const unscheduled = searchParams.get('unscheduled') === 'true';
  const overdue = searchParams.get('overdue') === 'true';
  const q = searchParams.get('q')?.trim().toLowerCase();

  let query = supabase
    .from('tasks')
    .select('*, subtasks(*)')
    .eq('user_id', user.id)
    .order('deadline_at', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(200);

  if (status) query = query.eq('status', status);
  if (priority) query = query.eq('priority', priority);
  if (category) query = query.eq('category', category);
  if (unscheduled) query = query.eq('status', 'todo');
  if (overdue) {
    query = query
      .in('status', ['todo', 'scheduled', 'in_progress'])
      .lt('deadline_at', new Date().toISOString());
  }

  const { data, error } = await query;
  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to list tasks.');

  const tasks = (data ?? []).filter((task) => {
    if (!q) return true;
    const title = String(task.title ?? '').toLowerCase();
    const desc = String(task.description ?? '').toLowerCase();
    return title.includes(q) || desc.includes(q);
  });

  return apiOk({ tasks });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  try {
    const rawBody: unknown = await request.json();
    const idem = await checkIdempotency(request, user.id, rawBody);
    if (idem.replayResponse) return idem.replayResponse;

    const parsed = CreateTaskSchema.safeParse(rawBody);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid task payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const { subtasks, ...fields } = parsed.data;
    const { data: task, error } = await supabase
      .from('tasks')
      .insert({
        ...fields,
        user_id: user.id,
        status: 'todo',
      })
      .select('*')
      .single();

    if (error || !task) {
      return apiError(500, 'INTERNAL_ERROR', 'Failed to create task.');
    }

    let createdSubtasks: unknown[] = [];
    if (subtasks && subtasks.length > 0) {
      const { data: stRows } = await supabase
        .from('subtasks')
        .insert(
          subtasks.map((title, idx) => ({
            task_id: task.id,
            user_id: user.id,
            title,
            sort_order: idx,
          })),
        )
        .select('*');
      createdSubtasks = stRows ?? [];
    }

    const payload = { task: { ...task, subtasks: createdSubtasks } };
    if (idem.save) await idem.save(201, payload);
    return apiOk(payload, 201);
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error creating task.');
  }
}
