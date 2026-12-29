import { detectConflicts } from '@/lib/scheduling/conflicts';
import { intervalsOverlap } from '@/lib/scheduling/intervals';
import type { ScheduleProposal } from '@/lib/validation/schemas';
import type { PlanningContext } from './context';

export type ViolationCode =
  | 'INVALID_INTERVAL'
  | 'UNKNOWN_ENTITY'
  | 'FIXED_ACTIVITY_PROTECTED'
  | 'INTERNAL_OVERLAP'
  | 'EXTERNAL_OVERLAP'
  | 'DEADLINE_VIOLATION'
  | 'OUTSIDE_AVAILABILITY'
  | 'UNACCOUNTED_TASK';

export interface ProposalViolation {
  code: ViolationCode;
  severity: 'hard' | 'warning';
  item_index?: number;
  entity_id?: string;
  message: string;
}

export interface ValidationReport {
  valid: boolean;
  hard_violation_count: number;
  warning_count: number;
  violations: ProposalViolation[];
}

/**
 * Deterministic validator that checks every AI-generated schedule proposal
 * against hard scheduling invariants before it can be shown as approvable.
 */
export function validateProposal(
  proposal: ScheduleProposal,
  context: PlanningContext,
  options?: { allowFixedMoves?: boolean; requireAllTasksAccounted?: boolean },
): ValidationReport {
  const violations: ProposalViolation[] = [];
  const allowFixedMoves = options?.allowFixedMoves ?? false;

  const taskMap = new Map(context.tasks.map((t) => [t.id, t]));
  const actMap = new Map(context.activities.map((a) => [a.id, a]));
  const proposedSlots: { idx: number; startMs: number; endMs: number; excludeId?: string }[] = [];
  const accountedTaskIds = new Set<string>();

  for (const un of proposal.unscheduled) {
    if (un.task_id) accountedTaskIds.add(un.task_id);
  }

  for (let i = 0; i < proposal.items.length; i++) {
    const item = proposal.items[i]!;

    if (item.action === 'create_activity') {
      const startMs = Date.parse(item.start_at);
      const endMs = Date.parse(item.end_at);

      if (!(endMs > startMs)) {
        violations.push({
          code: 'INVALID_INTERVAL',
          severity: 'hard',
          item_index: i,
          message: `"${item.title}" has end_at before or equal to start_at.`,
        });
        continue;
      }

      if (item.task_id) {
        const task = taskMap.get(item.task_id);
        if (!task) {
          violations.push({
            code: 'UNKNOWN_ENTITY',
            severity: 'hard',
            item_index: i,
            entity_id: item.task_id,
            message: `Referenced task ID "${item.task_id}" was not found in your pending tasks.`,
          });
        } else {
          accountedTaskIds.add(task.id);
          if (task.deadline_at && endMs > Date.parse(task.deadline_at)) {
            violations.push({
              code: 'DEADLINE_VIOLATION',
              severity: 'warning',
              item_index: i,
              entity_id: task.id,
              message: `"${item.title}" ends after its deadline.`,
            });
          }
        }
      }

      const conflicts = detectConflicts(
        {
          start_at: item.start_at,
          end_at: item.end_at,
          prep_buffer_minutes: item.prep_buffer_minutes,
        },
        context.activities,
        { freeBusy: context.freeBusy, defaultBufferMinutes: context.prefs.default_buffer_minutes },
      );

      for (const c of conflicts) {
        if (c.severity === 'HARD_FIXED_OVERLAP') {
          violations.push({
            code: 'EXTERNAL_OVERLAP',
            severity: 'hard',
            item_index: i,
            entity_id: c.conflicting_activity_id,
            message: c.message,
          });
        } else if (c.severity === 'UNAVAILABLE_PERIOD') {
          violations.push({
            code: 'OUTSIDE_AVAILABILITY',
            severity: 'warning',
            item_index: i,
            message: c.message,
          });
        }
      }

      proposedSlots.push({ idx: i, startMs, endMs });
    } else if (item.action === 'move_activity') {
      const target = actMap.get(item.activity_id);
      if (!target) {
        violations.push({
          code: 'UNKNOWN_ENTITY',
          severity: 'hard',
          item_index: i,
          entity_id: item.activity_id,
          message: `Referenced activity ID "${item.activity_id}" was not found.`,
        });
        continue;
      }

      if (target.is_fixed && !allowFixedMoves) {
        violations.push({
          code: 'FIXED_ACTIVITY_PROTECTED',
          severity: 'hard',
          item_index: i,
          entity_id: target.id,
          message: `Cannot move fixed commitment "${target.title}" without explicit permission.`,
        });
      }

      const startMs = Date.parse(item.new_start_at);
      const endMs = Date.parse(item.new_end_at);
      if (!(endMs > startMs)) {
        violations.push({
          code: 'INVALID_INTERVAL',
          severity: 'hard',
          item_index: i,
          message: `Move for "${target.title}" has invalid start/end times.`,
        });
        continue;
      }

      const conflicts = detectConflicts(
        {
          start_at: item.new_start_at,
          end_at: item.new_end_at,
          exclude_activity_id: target.id,
        },
        context.activities,
        { defaultBufferMinutes: context.prefs.default_buffer_minutes },
      );

      for (const c of conflicts) {
        if (c.severity === 'HARD_FIXED_OVERLAP') {
          violations.push({
            code: 'EXTERNAL_OVERLAP',
            severity: 'hard',
            item_index: i,
            entity_id: c.conflicting_activity_id,
            message: c.message,
          });
        }
      }

      proposedSlots.push({ idx: i, startMs, endMs, excludeId: target.id });
    }
  }

  // Check internal collisions between proposed items
  for (let a = 0; a < proposedSlots.length; a++) {
    for (let b = a + 1; b < proposedSlots.length; b++) {
      const left = proposedSlots[a]!;
      const right = proposedSlots[b]!;
      if (intervalsOverlap(left, right)) {
        violations.push({
          code: 'INTERNAL_OVERLAP',
          severity: 'hard',
          item_index: right.idx,
          message: `Proposed item #${right.idx + 1} overlaps proposed item #${left.idx + 1}.`,
        });
      }
    }
  }

  // Accounting check: flag pending tasks silently omitted by the model
  if (options?.requireAllTasksAccounted && proposal.status === 'proposal') {
    for (const task of context.tasks) {
      if (!accountedTaskIds.has(task.id)) {
        violations.push({
          code: 'UNACCOUNTED_TASK',
          severity: 'warning',
          entity_id: task.id,
          message: `Task "${task.title}" was neither scheduled nor listed in unscheduled.`,
        });
      }
    }
  }

  const hardCount = violations.filter((v) => v.severity === 'hard').length;
  const warningCount = violations.filter((v) => v.severity === 'warning').length;

  return {
    valid: hardCount === 0,
    hard_violation_count: hardCount,
    warning_count: warningCount,
    violations,
  };
}
