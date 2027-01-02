import { createAdminClient } from '@/lib/supabase/admin';
import { applyQuietHours, buildDedupeKey } from './dedupe';

/**
 * Schedules (or upserts via dedupe_key) an in-app reminder for an activity.
 * Cancels any stale pending reminders for the same activity first.
 * Safe no-op when SUPABASE_SERVICE_ROLE_KEY is absent in local dev.
 */
export async function syncActivityReminder(input: {
  userId: string;
  activityId: string;
  title: string;
  startAtIso: string;
  reminderLeadMinutes?: number | null;
}): Promise<void> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return;

  try {
    const admin = createAdminClient();

    // Cancel stale pending reminders for this activity
    await admin
      .from('notifications')
      .update({ status: 'cancelled' })
      .eq('user_id', input.userId)
      .eq('activity_id', input.activityId)
      .eq('status', 'pending');

    const [profileRes, prefRes] = await Promise.all([
      admin.from('profiles').select('timezone').eq('id', input.userId).maybeSingle(),
      admin.from('notification_preferences').select('*').eq('user_id', input.userId).maybeSingle(),
    ]);

    const pref = prefRes.data;
    if (pref && pref.in_app_enabled === false) return;

    const leadMinutes =
      input.reminderLeadMinutes ?? (pref?.default_lead_minutes as number | undefined) ?? 15;
    const rawTriggerMs = Date.parse(input.startAtIso) - leadMinutes * 60_000;
    if (rawTriggerMs <= Date.now()) return;

    const adjustedMs = applyQuietHours(rawTriggerMs, {
      quiet_hours_start: (pref?.quiet_hours_start as string | null | undefined) ?? null,
      quiet_hours_end: (pref?.quiet_hours_end as string | null | undefined) ?? null,
      timezone: (profileRes.data?.timezone as string | undefined) ?? 'UTC',
    });

    const scheduledForIso = new Date(adjustedMs).toISOString();
    const dedupeKey = buildDedupeKey({
      notificationType: 'upcoming_activity',
      entityId: input.activityId,
      leadMinutes,
      scheduledForIso,
      channel: 'in_app',
    });

    await admin.from('notifications').upsert(
      {
        user_id: input.userId,
        activity_id: input.activityId,
        notification_type: 'upcoming_activity',
        channel: 'in_app',
        title: `Upcoming: ${input.title}`,
        body:
          leadMinutes === 0
            ? `"${input.title}" is starting now.`
            : `"${input.title}" starts in ${leadMinutes} min.`,
        dedupe_key: dedupeKey,
        scheduled_for: scheduledForIso,
        status: 'pending',
      },
      { onConflict: 'user_id,dedupe_key' },
    );
  } catch {
    // Reminder scheduling must never fail core activity CRUD
  }
}

export async function cancelActivityReminders(userId: string, activityId: string): Promise<void> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  try {
    const admin = createAdminClient();
    await admin
      .from('notifications')
      .update({ status: 'cancelled' })
      .eq('user_id', userId)
      .eq('activity_id', activityId)
      .eq('status', 'pending');
  } catch {
    // Non-fatal
  }
}
