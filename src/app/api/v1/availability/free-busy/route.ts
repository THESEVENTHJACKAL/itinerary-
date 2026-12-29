import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { clampWindow, loadSchedulingContext } from '@/lib/scheduling/loader';

export async function GET(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  const { searchParams } = new URL(request.url);
  const now = new Date();
  const defaultFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const defaultTo = new Date(defaultFrom.getTime() + 86_400_000);

  const win = clampWindow(
    searchParams.get('from') ?? defaultFrom.toISOString(),
    searchParams.get('to') ?? defaultTo.toISOString(),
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

    return apiOk({
      window: {
        from: new Date(win.windowStartMs).toISOString(),
        to: new Date(win.windowEndMs).toISOString(),
      },
      timezone: ctx.prefs.timezone,
      ...ctx.freeBusy,
    });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Failed to calculate free/busy periods.');
  }
}
