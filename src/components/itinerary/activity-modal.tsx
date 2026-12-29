'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type {
  ActivityCategory,
  ExpandedActivity,
  Priority,
  ScheduleConflict,
} from '@/lib/scheduling/types';

export interface ActivityModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  initialActivity?: ExpandedActivity | null;
  defaultDate?: string; // YYYY-MM-DD
  linkedTask?: {
    id: string;
    title: string;
    durationMinutes: number;
    category: ActivityCategory;
    priority: Priority;
  } | null;
}

const CATEGORIES: { value: ActivityCategory; label: string }[] = [
  { value: 'work', label: 'Work' },
  { value: 'study', label: 'Study' },
  { value: 'personal', label: 'Personal' },
  { value: 'appointment', label: 'Appointment' },
  { value: 'errand', label: 'Errand' },
  { value: 'health_fitness', label: 'Health & fitness' },
  { value: 'family_social', label: 'Family & social' },
  { value: 'rest', label: 'Rest' },
  { value: 'other', label: 'Other' },
];

const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

function toLocalDateInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toLocalTimeInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function combineToIso(dateStr: string, timeStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1, hh ?? 9, mm ?? 0, 0).toISOString();
}

export function ActivityModal({
  open,
  onClose,
  onSaved,
  initialActivity,
  defaultDate,
  linkedTask,
}: ActivityModalProps) {
  const today = defaultDate ?? toLocalDateInput(new Date().toISOString());

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(today);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [category, setCategory] = useState<ActivityCategory>('personal');
  const [priority, setPriority] = useState<Priority>('medium');
  const [isFixed, setIsFixed] = useState(false);
  const [location, setLocation] = useState('');
  const [prepBuffer, setPrepBuffer] = useState(0);
  const [repeat, setRepeat] = useState<'none' | 'daily' | 'weekly'>('none');
  const [conflicts, setConflicts] = useState<ScheduleConflict[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConflicts([]);

    if (initialActivity) {
      setTitle(initialActivity.title);
      setDescription(initialActivity.description ?? '');
      setDate(toLocalDateInput(initialActivity.start_at));
      setStartTime(toLocalTimeInput(initialActivity.start_at));
      setEndTime(toLocalTimeInput(initialActivity.end_at));
      setCategory(initialActivity.category);
      setPriority(initialActivity.priority);
      setIsFixed(initialActivity.is_fixed);
      setLocation(initialActivity.location ?? '');
      setPrepBuffer(initialActivity.prep_buffer_minutes ?? 0);
      setRepeat('none');
    } else if (linkedTask) {
      setTitle(linkedTask.title);
      setDescription('');
      setDate(today);
      setStartTime('10:00');
      const endDate = new Date(combineToIso(today, '10:00'));
      endDate.setMinutes(endDate.getMinutes() + linkedTask.durationMinutes);
      setEndTime(toLocalTimeInput(endDate.toISOString()));
      setCategory(linkedTask.category);
      setPriority(linkedTask.priority);
      setIsFixed(false);
      setLocation('');
      setPrepBuffer(0);
      setRepeat('none');
    } else {
      setTitle('');
      setDescription('');
      setDate(today);
      setStartTime('09:00');
      setEndTime('10:00');
      setCategory('personal');
      setPriority('medium');
      setIsFixed(false);
      setLocation('');
      setPrepBuffer(0);
      setRepeat('none');
    }
  }, [open, initialActivity, linkedTask, today]);

  // Live conflict check preview
  useEffect(() => {
    if (!open || !date || !startTime || !endTime) return;
    const startIso = combineToIso(date, startTime);
    const endIso = combineToIso(date, endTime);
    if (Date.parse(endIso) <= Date.parse(startIso)) return;

    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/v1/itinerary/check-conflicts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            start_at: startIso,
            end_at: endIso,
            prep_buffer_minutes: prepBuffer,
            exclude_activity_id: initialActivity?.id,
          }),
        });
        if (!res.ok) return;
        const json = (await res.json()) as { conflicts?: ScheduleConflict[] };
        setConflicts(json.conflicts ?? []);
      } catch {
        // Ignore offline preview failures
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [open, date, startTime, endTime, prepBuffer, initialActivity?.id]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const startIso = combineToIso(date, startTime);
    const endIso = combineToIso(date, endTime);
    if (Date.parse(endIso) <= Date.parse(startIso)) {
      setError('End time must be after start time.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        category,
        priority,
        start_at: startIso,
        end_at: endIso,
        is_fixed: isFixed,
        location: location.trim() || null,
        prep_buffer_minutes: prepBuffer,
        ...(initialActivity
          ? {
              expected_version: initialActivity.version,
              scope: initialActivity.is_recurring_instance ? 'this_only' : 'series',
              occurrence_start_at: initialActivity.is_recurring_instance
                ? initialActivity.original_start_at
                : undefined,
            }
          : {
              task_id: linkedTask?.id ?? null,
              recurrence:
                repeat === 'none'
                  ? null
                  : {
                      frequency: repeat,
                      interval: 1,
                    },
            }),
      };

      const url = initialActivity
        ? `/api/v1/activities/${initialActivity.id}`
        : '/api/v1/activities';
      const method = initialActivity ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(method === 'POST' ? { 'Idempotency-Key': crypto.randomUUID() } : {}),
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setError(errJson?.error?.message ?? 'Could not save activity.');
        return;
      }

      onSaved();
      onClose();
    } catch {
      setError('Network error while saving activity.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!initialActivity) return;
    setSaving(true);
    setError(null);
    try {
      const qs = initialActivity.is_recurring_instance
        ? `?scope=this_only&occurrenceStart=${encodeURIComponent(initialActivity.original_start_at)}`
        : '?scope=series';
      const res = await fetch(`/api/v1/activities/${initialActivity.id}${qs}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        setError('Failed to delete activity.');
        return;
      }
      onSaved();
      onClose();
    } catch {
      setError('Network error while deleting activity.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="activity-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-border bg-surface p-5 sm:rounded-2xl">
        <div className="flex items-center justify-between">
          <h2 id="activity-modal-title" className="text-lg font-semibold text-ink">
            {initialActivity ? 'Edit activity' : linkedTask ? 'Schedule task' : 'New activity'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="space-y-1">
            <label htmlFor="act-title" className="block text-sm font-medium text-ink">
              Title
            </label>
            <input
              id="act-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Dentist appointment, Deep work"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label htmlFor="act-date" className="block text-sm font-medium text-ink">
                Date
              </label>
              <input
                id="act-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="act-start" className="block text-sm font-medium text-ink">
                Start
              </label>
              <input
                id="act-start"
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="act-end" className="block text-sm font-medium text-ink">
                End
              </label>
              <input
                id="act-end"
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
              />
            </div>
          </div>

          {conflicts.length > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-warning"
            >
              <p className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                Scheduling conflict{conflicts.length > 1 ? 's' : ''} detected
              </p>
              <ul className="mt-1 list-disc pl-5 text-xs">
                {conflicts.map((c, idx) => (
                  <li key={`${c.severity}-${idx}`}>{c.message}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="act-category" className="block text-sm font-medium text-ink">
                Category
              </label>
              <select
                id="act-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ActivityCategory)}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="act-priority" className="block text-sm font-medium text-ink">
                Priority
              </label>
              <select
                id="act-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
              >
                {PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="act-buffer" className="block text-sm font-medium text-ink">
                Prep buffer (min)
              </label>
              <input
                id="act-buffer"
                type="number"
                min={0}
                max={180}
                value={prepBuffer}
                onChange={(e) => setPrepBuffer(Number(e.target.value) || 0)}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
              />
            </div>
            {!initialActivity && (
              <div className="space-y-1">
                <label htmlFor="act-repeat" className="block text-sm font-medium text-ink">
                  Repeat
                </label>
                <select
                  id="act-repeat"
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value as 'none' | 'daily' | 'weekly')}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                >
                  <option value="none">Does not repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="act-location" className="block text-sm font-medium text-ink">
              Location (optional)
            </label>
            <input
              id="act-location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3">
            <input
              type="checkbox"
              checked={isFixed}
              onChange={(e) => setIsFixed(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border"
            />
            <span>
              <span className="block text-sm font-medium text-ink">Fixed commitment</span>
              <span className="block text-xs text-muted">
                Protected from automatic AI rescheduling.
              </span>
            </span>
          </label>

          <div className="space-y-1">
            <label htmlFor="act-desc" className="block text-sm font-medium text-ink">
              Notes (optional)
            </label>
            <textarea
              id="act-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {initialActivity ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className="min-h-[44px] rounded-lg px-3 text-sm font-medium text-danger hover:bg-red-50 disabled:opacity-50"
              >
                {initialActivity.is_recurring_instance ? 'Skip occurrence' : 'Delete'}
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-lg border border-border px-4 text-sm font-medium text-ink hover:bg-canvas"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
