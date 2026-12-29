'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarPlus, CheckCircle2, Circle, Plus, Trash2 } from 'lucide-react';
import { ActivityModal } from '@/components/itinerary/activity-modal';
import { StatusBadge } from '@/components/ui/badge';
import type { ActivityCategory, Priority } from '@/lib/scheduling/types';
import { cn } from '@/lib/utils';

interface Subtask {
  id: string;
  title: string;
  is_completed: boolean;
}

interface Task {
  id: string;
  title: string;
  description: string | null;
  estimated_duration_minutes: number;
  deadline_at: string | null;
  priority: Priority;
  status: 'todo' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  category: ActivityCategory;
  version: number;
  subtasks?: Subtask[];
}

type FilterTab = 'unscheduled' | 'overdue' | 'scheduled' | 'completed';

export function TasksView() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [tab, setTab] = useState<FilterTab>('unscheduled');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newDuration, setNewDuration] = useState(30);
  const [newPriority, setNewPriority] = useState<Priority>('medium');
  const [newDeadline, setNewDeadline] = useState('');
  const [schedulingTask, setSchedulingTask] = useState<Task | null>(null);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/tasks');
      if (res.status === 401) {
        setError('Sign in to manage your tasks.');
        setTasks([]);
        return;
      }
      if (!res.ok) {
        setError('Failed to load tasks.');
        return;
      }
      const json = (await res.json()) as { tasks: Task[] };
      setTasks(json.tasks ?? []);
    } catch {
      setError('Unable to reach server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  async function handleAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setError(null);

    const res = await fetch('/api/v1/tasks', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify({
        title: newTitle.trim(),
        estimated_duration_minutes: newDuration,
        priority: newPriority,
        deadline_at: newDeadline ? new Date(`${newDeadline}T23:59:00`).toISOString() : null,
      }),
    });

    if (!res.ok) {
      setError('Could not add task.');
      return;
    }

    setNewTitle('');
    setNewDuration(30);
    setNewPriority('medium');
    setNewDeadline('');
    void loadTasks();
  }

  async function toggleTask(task: Task) {
    await fetch(`/api/v1/tasks/${task.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed: task.status !== 'completed' }),
    });
    void loadTasks();
  }

  async function deleteTask(id: string) {
    await fetch(`/api/v1/tasks/${id}`, { method: 'DELETE' });
    void loadTasks();
  }

  async function toggleSubtask(taskId: string, sub: Subtask) {
    await fetch(`/api/v1/tasks/${taskId}/subtasks`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subtask_id: sub.id, is_completed: !sub.is_completed }),
    });
    void loadTasks();
  }

  const nowMs = Date.now();
  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      if (tab === 'completed') return t.status === 'completed';
      if (tab === 'scheduled') return t.status === 'scheduled' || t.status === 'in_progress';
      if (tab === 'overdue') {
        return (
          t.status !== 'completed' &&
          t.status !== 'cancelled' &&
          t.deadline_at !== null &&
          Date.parse(t.deadline_at) < nowMs
        );
      }
      return t.status === 'todo';
    });
  }, [tasks, tab, nowMs]);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Tasks</h1>
        <p className="text-sm text-muted">
          Track flexible tasks, deadlines, priorities, and subtasks before placing them on your itinerary.
        </p>
      </header>

      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-12"
      >
        <input
          required
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Add a task..."
          aria-label="Task title"
          className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink sm:col-span-5"
        />
        <input
          type="number"
          min={5}
          max={1440}
          value={newDuration}
          onChange={(e) => setNewDuration(Number(e.target.value) || 30)}
          aria-label="Estimated duration in minutes"
          title="Duration (minutes)"
          className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink sm:col-span-2"
        />
        <select
          value={newPriority}
          onChange={(e) => setNewPriority(e.target.value as Priority)}
          aria-label="Priority"
          className="rounded-lg border border-border bg-surface px-2 py-2 text-sm text-ink sm:col-span-2"
        >
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </select>
        <input
          type="date"
          value={newDeadline}
          onChange={(e) => setNewDeadline(e.target.value)}
          aria-label="Deadline"
          className="rounded-lg border border-border bg-surface px-2 py-2 text-sm text-ink sm:col-span-2"
        />
        <button
          type="submit"
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-brand px-3 text-sm font-medium text-white hover:bg-brand-hover sm:col-span-1"
          aria-label="Add task"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>

      <div role="tablist" aria-label="Task filters" className="flex flex-wrap gap-2">
        {(['unscheduled', 'overdue', 'scheduled', 'completed'] as FilterTab[]).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn(
              'min-h-[40px] rounded-lg border px-3 text-xs font-medium capitalize',
              tab === t
                ? 'border-brand bg-brand-soft text-brand'
                : 'border-border bg-surface text-muted hover:text-ink',
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-danger">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted">
          Loading tasks...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center text-sm text-muted">
          No {tab} tasks right now.
        </div>
      ) : (
        <ul className="space-y-2">
          {filtered.map((task) => {
            const isOverdue =
              task.status !== 'completed' &&
              task.deadline_at !== null &&
              Date.parse(task.deadline_at) < nowMs;
            return (
              <li key={task.id} className="rounded-xl border border-border bg-surface p-3">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => void toggleTask(task)}
                    aria-label={
                      task.status === 'completed'
                        ? `Reopen ${task.title}`
                        : `Complete ${task.title}`
                    }
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
                  >
                    {task.status === 'completed' ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Circle className="h-5 w-5" aria-hidden="true" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'text-sm font-semibold text-ink',
                          task.status === 'completed' && 'line-through opacity-60',
                        )}
                      >
                        {task.title}
                      </span>
                      <StatusBadge
                        tone={
                          task.priority === 'urgent'
                            ? 'danger'
                            : task.priority === 'high'
                              ? 'warning'
                              : 'neutral'
                        }
                      >
                        {task.priority}
                      </StatusBadge>
                      {isOverdue && <StatusBadge tone="danger">Overdue</StatusBadge>}
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {task.estimated_duration_minutes} min
                      {task.deadline_at
                        ? ` · Due ${new Date(task.deadline_at).toLocaleDateString()}`
                        : ''}
                    </p>

                    {task.subtasks && task.subtasks.length > 0 && (
                      <ul className="mt-2 space-y-1 border-t border-border pt-2">
                        {task.subtasks.map((sub) => (
                          <li key={sub.id}>
                            <label className="flex cursor-pointer items-center gap-2 text-xs text-ink">
                              <input
                                type="checkbox"
                                checked={sub.is_completed}
                                onChange={() => void toggleSubtask(task.id, sub)}
                                className="h-3.5 w-3.5 rounded border-border"
                              />
                              <span className={cn(sub.is_completed && 'line-through text-muted')}>
                                {sub.title}
                              </span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {task.status === 'todo' && (
                      <button
                        type="button"
                        onClick={() => setSchedulingTask(task)}
                        title="Schedule on itinerary"
                        aria-label={`Schedule ${task.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-brand hover:bg-brand-soft"
                      >
                        <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void deleteTask(task.id)}
                      aria-label={`Delete ${task.title}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-red-50 hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ActivityModal
        open={schedulingTask !== null}
        onClose={() => setSchedulingTask(null)}
        onSaved={() => void loadTasks()}
        linkedTask={
          schedulingTask
            ? {
                id: schedulingTask.id,
                title: schedulingTask.title,
                durationMinutes: schedulingTask.estimated_duration_minutes,
                category: schedulingTask.category,
                priority: schedulingTask.priority,
              }
            : null
        }
      />
    </div>
  );
}
