import { z } from 'zod';
import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';

const CreateConvSchema = z.object({
  title: z.string().trim().max(120).optional(),
});

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  const { data, error } = await supabase
    .from('ai_conversations')
    .select('*')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false })
    .limit(50);

  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to list conversations.');
  return apiOk({ conversations: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  try {
    const body: unknown = await request.json().catch(() => ({}));
    const parsed = CreateConvSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid conversation payload.');
    }

    const { data, error } = await supabase
      .from('ai_conversations')
      .insert({ user_id: user.id, title: parsed.data.title ?? 'New planning chat' })
      .select('*')
      .single();

    if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to create conversation.');
    return apiOk({ conversation: data }, 201);
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error creating conversation.');
  }
}
