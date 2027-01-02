import { requireUser } from '@/lib/api/auth';
import { apiError } from '@/lib/api/response';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Full user data export as downloadable JSON (Technical PRD §5.5).
 */
export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  try {
    const [
      profile,
      preferences,
      notificationPreferences,
      availabilityRules,
      availabilityExceptions,
      tasks,
      subtasks,
      activities,
      recurrenceRules,
      activityExceptions,
      studyProjects,
      studyDocuments,
      studyTopics,
      studySessions,
      learningResources,
      aiConversations,
      aiMessages,
      aiPlanProposals,
      notifications,
    ] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase.from('user_preferences').select('*').eq('user_id', user.id).maybeSingle(),
      supabase.from('notification_preferences').select('*').eq('user_id', user.id).maybeSingle(),
      supabase.from('availability_rules').select('*').eq('user_id', user.id),
      supabase.from('availability_exceptions').select('*').eq('user_id', user.id),
      supabase.from('tasks').select('*').eq('user_id', user.id),
      supabase.from('subtasks').select('*').eq('user_id', user.id),
      supabase.from('activities').select('*').eq('user_id', user.id),
      supabase.from('recurrence_rules').select('*').eq('user_id', user.id),
      supabase.from('activity_exceptions').select('*').eq('user_id', user.id),
      supabase.from('study_projects').select('*').eq('user_id', user.id),
      supabase.from('study_documents').select('id, study_project_id, file_name, mime_type, file_size_bytes, page_count, processing_status, created_at').eq('user_id', user.id),
      supabase.from('study_topics').select('*').eq('user_id', user.id),
      supabase.from('study_sessions').select('*').eq('user_id', user.id),
      supabase.from('learning_resources').select('*').eq('user_id', user.id),
      supabase.from('ai_conversations').select('*').eq('user_id', user.id),
      supabase.from('ai_messages').select('*').eq('user_id', user.id),
      supabase.from('ai_plan_proposals').select('*').eq('user_id', user.id),
      supabase.from('notifications').select('*').eq('user_id', user.id),
    ]);

    const exportPayload = {
      exported_at: new Date().toISOString(),
      user_id: user.id,
      profile: profile.data,
      user_preferences: preferences.data,
      notification_preferences: notificationPreferences.data,
      availability_rules: availabilityRules.data ?? [],
      availability_exceptions: availabilityExceptions.data ?? [],
      tasks: tasks.data ?? [],
      subtasks: subtasks.data ?? [],
      activities: activities.data ?? [],
      recurrence_rules: recurrenceRules.data ?? [],
      activity_exceptions: activityExceptions.data ?? [],
      study_projects: studyProjects.data ?? [],
      study_documents: studyDocuments.data ?? [],
      study_topics: studyTopics.data ?? [],
      study_sessions: studySessions.data ?? [],
      learning_resources: learningResources.data ?? [],
      ai_conversations: aiConversations.data ?? [],
      ai_messages: aiMessages.data ?? [],
      ai_plan_proposals: aiPlanProposals.data ?? [],
      notifications: notifications.data ?? [],
    };

    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const admin = createAdminClient();
      await admin.from('audit_events').insert({
        user_id: user.id,
        event_type: 'data_exported',
        entity_type: 'profile',
        entity_id: user.id,
      });
    }

    return new Response(JSON.stringify(exportPayload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="personal-itinerary-export-${new Date().toISOString().slice(0, 10)}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Failed to export account data.');
  }
}
