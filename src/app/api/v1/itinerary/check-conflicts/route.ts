import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { detectConflicts } from '@/lib/scheduling/conflicts';
import { loadSchedulingContext } from '@/lib/scheduling/loader';
import { CheckConflictsSchema } from '@/lib/validation/schemas';

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  try {
    const body: unknown = await request.json();
    const parsed = CheckConflictsSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid conflict check payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const startMs = Date.parse(parsed.data.start_at) - 86_400_000;
    const endMs = Date.parse(parsed.data.end_at) + 86_400_000;
    const ctx = await loadSchedulingContext(supabase, user.id, startMs, endMs);

    const conflicts = detectConflicts(parsed.data, ctx.expandedActivities, {
      freeBusy: ctx.freeBusy,
      defaultBufferMinutes: ctx.prefs.default_buffer_minutes,
    });

    return apiOk({ conflicts, has_conflicts: conflicts.length > 0 });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Failed to check conflicts.');
  }
}
