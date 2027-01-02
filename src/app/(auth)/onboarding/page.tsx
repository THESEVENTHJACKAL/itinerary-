'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function OnboardingPage() {
  const router = useRouter();
  const [wakeTime, setWakeTime] = useState('07:00');
  const [sleepTime, setSleepTime] = useState('23:00');
  const [planWeekends, setPlanWeekends] = useState(true);
  const [defaultBuffer, setDefaultBuffer] = useState(5);
  const [saving, setSaving] = useState(false);

  async function save(skip: boolean) {
    setSaving(true);
    try {
      await fetch('/api/v1/me/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(skip
            ? {}
            : {
                wake_time: wakeTime,
                sleep_time: sleepTime,
                plan_weekends: planWeekends,
                default_buffer_minutes: defaultBuffer,
              }),
          complete_onboarding: true,
        }),
      });
    } finally {
      setSaving(false);
      router.push('/');
      router.refresh();
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5 rounded-xl border border-border bg-surface p-6">
        <header>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Set up your planning hours</h1>
          <p className="mt-1 text-sm text-muted">
            Tell us your typical day so schedules stay realistic. You can skip or change these anytime in Settings.
          </p>
        </header>

        <div className="grid grid-cols-2 gap-3">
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
        </div>

        <label className="block space-y-1 text-sm">
          <span className="font-medium text-ink">Buffer between activities (minutes)</span>
          <input
            type="number"
            min={0}
            max={60}
            value={defaultBuffer}
            onChange={(e) => setDefaultBuffer(Number(e.target.value) || 0)}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
          />
        </label>

        <label className="flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={planWeekends}
            onChange={(e) => setPlanWeekends(e.target.checked)}
            className="h-4 w-4 rounded border-border"
          />
          Include weekends in planning hours
        </label>

        <div className="flex items-center justify-between gap-3 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void save(true)}
            className="min-h-[44px] rounded-lg px-3 text-sm font-medium text-muted hover:text-ink"
          >
            Skip for now
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void save(false)}
            className="min-h-[44px] rounded-lg bg-brand px-5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Finish setup'}
          </button>
        </div>
      </div>
    </div>
  );
}
