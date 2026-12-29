export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export type ActivityCategory =
  | 'work'
  | 'study'
  | 'personal'
  | 'appointment'
  | 'errand'
  | 'health_fitness'
  | 'family_social'
  | 'rest'
  | 'other';

export type ActivityStatus =
  | 'planned'
  | 'in_progress'
  | 'completed'
  | 'skipped'
  | 'rescheduled';

export type ActivitySource = 'manual' | 'ai' | 'study_plan' | 'integration';

export type AvailabilityType = 'available' | 'unavailable';

export interface TimeInterval {
  /** Inclusive start timestamp in epoch milliseconds (UTC) */
  startMs: number;
  /** Exclusive end timestamp in epoch milliseconds (UTC) */
  endMs: number;
}

export interface IsoInterval {
  start_at: string;
  end_at: string;
  duration_minutes: number;
}

export interface AvailabilityRule {
  id: string;
  day_of_week: number; // 0 = Sun .. 6 = Sat
  start_time: string; // HH:mm or HH:mm:ss
  end_time: string; // HH:mm or HH:mm:ss (start_time > end_time wraps midnight)
  availability_type: AvailabilityType;
  label?: string | null;
  is_active: boolean;
}

export interface AvailabilityException {
  id: string;
  start_at: string;
  end_at: string;
  exception_type: AvailabilityType;
  note?: string | null;
}

export interface UserSchedulingPrefs {
  timezone: string;
  wake_time: string; // HH:mm
  sleep_time: string; // HH:mm
  plan_weekends: boolean;
  default_buffer_minutes: number;
  break_duration_minutes: number;
}

export interface ActivityRecord {
  id: string;
  task_id?: string | null;
  title: string;
  description?: string | null;
  category: ActivityCategory;
  start_at: string;
  end_at: string;
  timezone: string;
  is_fixed: boolean;
  allow_overlap: boolean;
  priority: Priority;
  status: ActivityStatus;
  location?: string | null;
  prep_buffer_minutes: number;
  reminder_lead_minutes?: number | null;
  source: ActivitySource;
  actual_duration_minutes?: number | null;
  completed_at?: string | null;
  missed_at?: string | null;
  version: number;
}

export interface RecurrenceRuleRecord {
  id: string;
  activity_id?: string | null;
  task_id?: string | null;
  frequency: 'daily' | 'weekly' | 'monthly' | 'custom';
  interval: number;
  days_of_week?: number[] | null;
  rrule: string;
  timezone: string;
  ends_at?: string | null;
  occurrence_count?: number | null;
}

export interface ActivityExceptionRecord {
  id: string;
  activity_id: string;
  original_start_at: string;
  exception_kind: 'cancelled' | 'override';
  override_title?: string | null;
  override_start_at?: string | null;
  override_end_at?: string | null;
  override_status?: ActivityStatus | null;
  override_notes?: string | null;
  actual_duration_minutes?: number | null;
  completed_at?: string | null;
}

export interface ExpandedActivity extends ActivityRecord {
  /** For recurring occurrences, identifies the base series start time */
  original_start_at: string;
  is_recurring_instance: boolean;
  recurrence_rule_id?: string | null;
}

export type ConflictSeverity =
  | 'HARD_FIXED_OVERLAP'
  | 'SOFT_FLEXIBLE_OVERLAP'
  | 'UNAVAILABLE_PERIOD'
  | 'BUFFER_VIOLATION'
  | 'DEADLINE_VIOLATION';

export interface ScheduleConflict {
  severity: ConflictSeverity;
  message: string;
  conflicting_activity_id?: string;
  conflicting_title?: string;
  overlap_start_at: string;
  overlap_end_at: string;
}

export interface FreeBusyResult {
  free_slots: IsoInterval[];
  busy_blocks: IsoInterval[];
  total_free_minutes: number;
  total_busy_minutes: number;
}
