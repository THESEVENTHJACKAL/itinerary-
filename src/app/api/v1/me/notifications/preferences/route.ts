import { z } from 'zod';
import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { TimeHHMMSchema } from '@/lib/validation/schemas';

const UpdateNotificationPrefsSchema = z.object({
  in_app_enabled: z.boolean().optional(),
  browser_enabled: z.boolean().optional(),
  push_enabled: z.boolean().optional(),
  email_enabled: z.boolean().optional(),
  default_lead_minutes: z.number().int().min(0).max(1440).optional(),
  quiet_hours_start: TimeHHMMSchema.nullable().optional(),
  quiet_hours_end: TimeHHMMSchema.nullable().optional(),
  daily_summary_enabled: z.boolean().optional(),
  daily_summary_time: TimeHHMMSchema.nullable().optional(),
  weekly_reminder_enabled: z.boolean().optional(),
  weekly_reminder_day: z.number().int().min(0).max(6).optional(),
  weekly_reminder_time: TimeHHMMSchema.nullable().optional(),
});

export async function PATCH(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  try {
    const body: unknown = await request.json();
    const parsed = UpdateNotificationPrefsSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid notification preferences payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const { data, error } = await supabase
      .from('notification_preferences')
      .update(parsed.data)
      .eq('user_id', user.id)
      .select('*')
      .single();

    if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to update notification preferences.');
    return apiOk({ notification_preferences: data });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error updating notification preferences.');
  }
}
