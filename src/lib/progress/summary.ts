export interface ProgressActivityInput {
  start_at: string;
  end_at: string;
  status: string;
  actual_duration_minutes?: number | null;
}

export interface ProgressTaskInput {
  status: string;
}

export interface ProgressStudySessionInput {
  status: string;
}

export interface ProgressStudyTopicInput {
  status: string;
}

export interface ProgressSummary {
  activities_total: number;
  activities_completed: number;
  activities_skipped: number;
  activity_completion_rate: number; // 0..100
  planned_minutes: number;
  actual_minutes_logged: number;
  tasks_completed: number;
  tasks_total: number;
  study_sessions_completed: number;
  study_sessions_missed: number;
  study_topics_completed: number;
  study_topics_total: number;
}

export function computeProgressSummary(input: {
  activities: readonly ProgressActivityInput[];
  tasks: readonly ProgressTaskInput[];
  studySessions: readonly ProgressStudySessionInput[];
  studyTopics: readonly ProgressStudyTopicInput[];
}): ProgressSummary {
  const totalAct = input.activities.length;
  const completedAct = input.activities.filter((a) => a.status === 'completed').length;
  const skippedAct = input.activities.filter((a) => a.status === 'skipped').length;

  let plannedMinutes = 0;
  let actualMinutes = 0;
  for (const a of input.activities) {
    const dur = Math.max(0, Math.round((Date.parse(a.end_at) - Date.parse(a.start_at)) / 60_000));
    plannedMinutes += dur;
    if (typeof a.actual_duration_minutes === 'number' && a.actual_duration_minutes > 0) {
      actualMinutes += a.actual_duration_minutes;
    }
  }

  return {
    activities_total: totalAct,
    activities_completed: completedAct,
    activities_skipped: skippedAct,
    activity_completion_rate: totalAct > 0 ? Math.round((completedAct / totalAct) * 100) : 0,
    planned_minutes: plannedMinutes,
    actual_minutes_logged: actualMinutes,
    tasks_completed: input.tasks.filter((t) => t.status === 'completed').length,
    tasks_total: input.tasks.length,
    study_sessions_completed: input.studySessions.filter((s) => s.status === 'completed').length,
    study_sessions_missed: input.studySessions.filter((s) => s.status === 'missed').length,
    study_topics_completed: input.studyTopics.filter((t) => t.status === 'completed').length,
    study_topics_total: input.studyTopics.length,
  };
}
