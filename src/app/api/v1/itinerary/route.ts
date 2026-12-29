import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { clampWindow, loadSchedulingContext } from '@/lib/scheduling/loader';

export async function GET(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  const { searchParams } = new URL(request.url);
  const fromParam = searchParams.get('from');
  const toParam = searchParams.get('to');
  const category = searchParams.get('category');
  const status = searchParams.get('status');
  const priority = searchParams.get('priority');
  const q = searchParams.get('q')?.trim().toLowerCase();

  const now = new Date();
  const defaultFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const defaultTo = new Date(defaultFrom.getTime() + 7 * 86_400_000);

  const win = clampWindow(
    fromParam ?? defaultFrom.toISOString(),
    toParam ?? defaultTo.toISOString(),
  );
  if (!win) {
    return apiError(400, 'VALIDATION_ERROR', 'Invalid from/to date range.');
  }

  try {
    const ctx = await loadSchedulingContext(
      supabase,
      user.id,
      win.windowStartMs,
      win.windowEndMs,
      { includeBuffers: searchParams.get('includeBuffers') !== 'false' },
    );

    const filtered = ctx.expandedActivities.filter((act) => {
      if (category && act.category !== category) return false;
      if (status && act.status !== status) return false;
      if (priority && act.priority !== priority) return false;
      if (
        q &&
        !act.title.toLowerCase().includes(q) &&
        !(act.description ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return apiOk({
      window: {
        from: new Date(win.windowStartMs).toISOString(),
        to: new Date(win.windowEndMs).toISOString(),
      },
      timezone: ctx.prefs.timezone,
      activities: filtered,
      free_busy: ctx.freeBusy,
    });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Failed to load itinerary.');
  }
}
