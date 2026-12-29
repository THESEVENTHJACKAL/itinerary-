'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { AvailabilityRule } from '@/lib/scheduling/types';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function SettingsView() {
  const [displayName, setDisplayName] = useState('');
  const [timezone, setTimezone] = useState('UTC');
  const [timeFormat, setTimeFormat] = useState<'12h' | '24h'>('24h');
  const [wakeTime, setWakeTime] = useState('07:00');
  const [sleepTime, setSleepTime] = useState('23:00');
  const [defaultBuffer, setDefaultBuffer] = useState(5);
  const [planWeekends, setPlanWeekends] = useState(true);
  const [rules, setRules] = useState<Omit<AvailabilityRule, 'id'>[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [meRes, availRes] = await Promise.all([
        fetch('/api/v1/me'),
        fetch('/api/v1/availability'),
      ]);
      if (!meRes.ok) {
        setError('Sign in to edit your profile and availability settings.');
        return;
      }
      const me = (await meRes.json()) as {
        profile?: { display_name?: string; timezone?: string; time_format?: '12h' | '24h' };
        preferences?: {
          wake_time?: string;
          sleep_time?: string;
          default_buffer_minutes?: number;
          plan_weekends?: boolean;
        };
      };
      setDisplayName(me.profile?.display_name ?? '');
      setTimezone(me.profile?.timezone ?? 'UTC');
      setTimeFormat(me.profile?.time_format ?? '24h');
      setWakeTime(me.preferences?.wake_time?.slice(0, 5) ?? '07:00');
      setSleepTime(me.preferences?.sleep_time?.slice(0, 5) ?? '23:00');
      setDefaultBuffer(me.preferences?.default_buffer_minutes ?? 5);
      setPlanWeekends(me.preferences?.plan_weekends ?? true);

      if (availRes.ok) {
        const av = (await availRes.json()) as { rules: AvailabilityRule[] };
        setRules(
          (av.rules ?? []).map((r) => ({
            day_of_week: r.day_of_week,
            start_time: r.start_time.slice(0, 5),
            end_time: r.end_time.slice(0, 5),
            availability_type: r.availability_type,
            label: r.label ?? '',
            is_active: r.is_active,
          })),
        );
      }
    } catch {
      setError('Unable to load settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveProfileAndPrefs(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatusMsg(null);
    setError(null);

    const [pRes, prefRes] = await Promise.all([
      fetch('/api/v1/me/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ display_name: displayName, timezone, time_format: timeFormat }),
      }),
      fetch('/api/v1/me/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wake_time: wakeTime,
          sleep_time: sleepTime,
          default_buffer_minutes: defaultBuffer,
          plan_weekends: planWeekends,
        }),
      }),
    ]);

    if (!pRes.ok || !prefRes.ok) {
      setError('Could not save profile or preferences. Check that the timezone is valid IANA format.');
      return;
    }
    setStatusMsg('Profile and planning preferences saved.');
  }

  async function saveRules() {
    setStatusMsg(null);
    setError(null);
    const res = await fetch('/api/v1/availability/rules', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rules }),
    });
    if (!res.ok) {
      setError('Could not save availability rules.');
      return;
    }
    setStatusMsg('Availability rules saved.');
  }

  if (loading) {
    return <p className="text-sm text-muted">Loading settings...</p>;
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Settings</h1>
        <p className="text-sm text-muted">
          Manage your profile, time zone, planning preferences, and recurring availability.
        </p>
      </header>

      {statusMsg && (
        <p role="status" className="rounded-lg bg-brand-soft px-4 py-2 text-sm text-brand">
          {statusMsg}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      <form
        onSubmit={saveProfileAndPrefs}
        className="space-y-4 rounded-xl border border-border bg-surface p-5"
      >
        <h2 className="text-base font-semibold text-ink">Profile &amp; planning defaults</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">Display name</span>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">Time zone (IANA)</span>
            <input
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              placeholder="e.g. Africa/Lagos, Europe/London"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">Wake time</span>
            <input
              type="time"
              value={wakeTime}
              onChange={(e) => setWakeTime(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">Sleep time</span>
            <input
              type="time"
              value={sleepTime}
              onChange={(e) => setSleepTime(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">Time format</span>
            <select
              value={timeFormat}
              onChange={(e) => setTimeFormat(e.target.value as '12h' | '24h')}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="24h">24-hour</option>
              <option value="12h">12-hour</option>
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">Default buffer (min)</span>
            <input
              type="number"
              min={0}
              max={60}
              value={defaultBuffer}
              onChange={(e) => setDefaultBuffer(Number(e.target.value) || 0)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
            />
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={planWeekends}
            onChange={(e) => setPlanWeekends(e.target.checked)}
            className="h-4 w-4 rounded border-border"
          />
          Include weekends in planning hours
        </label>
        <button
          type="submit"
          className="min-h-[44px] rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover"
        >
          Save preferences
        </button>
      </form>

      <section className="space-y-4 rounded-xl border border-border bg-surface p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink">Recurring availability rules</h2>
            <p className="text-xs text-muted">Mark regular work, school, or busy hours.</p>
          </div>
          <button
            type="button"
            onClick={() =>
              setRules((prev) => [
                ...prev,
                {
                  day_of_week: 1,
                  start_time: '09:00',
                  end_time: '17:00',
                  availability_type: 'unavailable',
                  label: 'Work',
                  is_active: true,
                },
              ])
            }
            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-border px-3 text-xs font-medium text-ink hover:bg-canvas"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add rule
          </button>
        </div>

        {rules.length === 0 ? (
          <p className="text-sm text-muted">No recurring rules yet.</p>
        ) : (
          <ul className="space-y-2">
            {rules.map((r, idx) => (
              <li key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
                <select
                  value={r.day_of_week}
                  onChange={(e) =>
                    setRules((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, day_of_week: Number(e.target.value) } : row,
                      ),
                    )
                  }
                  className="rounded-lg border border-border bg-surface px-2 py-2 text-xs text-ink sm:col-span-2"
                >
                  {DAYS.map((d, di) => (
                    <option key={d} value={di}>
                      {d}
                    </option>
                  ))}
                </select>
                <input
                  type="time"
                  value={r.start_time}
                  onChange={(e) =>
                    setRules((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, start_time: e.target.value } : row,
                      ),
                    )
                  }
                  className="rounded-lg border border-border bg-surface px-2 py-2 text-xs text-ink sm:col-span-2"
                />
                <input
                  type="time"
                  value={r.end_time}
                  onChange={(e) =>
                    setRules((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, end_time: e.target.value } : row,
                      ),
                    )
                  }
                  className="rounded-lg border border-border bg-surface px-2 py-2 text-xs text-ink sm:col-span-2"
                />
                <select
                  value={r.availability_type}
                  onChange={(e) =>
                    setRules((prev) =>
                      prev.map((row, i) =>
                        i === idx
                          ? { ...row, availability_type: e.target.value as 'available' | 'unavailable' }
                          : row,
                      ),
                    )
                  }
                  className="rounded-lg border border-border bg-surface px-2 py-2 text-xs text-ink sm:col-span-2"
                >
                  <option value="unavailable">Busy / Unavailable</option>
                  <option value="available">Available</option>
                </select>
                <input
                  value={r.label ?? ''}
                  placeholder="Label"
                  onChange={(e) =>
                    setRules((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row)),
                    )
                  }
                  className="rounded-lg border border-border bg-surface px-2 py-2 text-xs text-ink sm:col-span-3"
                />
                <button
                  type="button"
                  onClick={() => setRules((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Remove rule"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-red-50 hover:text-danger sm:col-span-1"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <button
          type="button"
          onClick={() => void saveRules()}
          className="min-h-[44px] rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover"
        >
          Save availability rules
        </button>
      </section>
    </div>
  );
}
