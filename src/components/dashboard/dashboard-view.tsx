'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, Clock, Sparkles } from 'lucide-react';
import { StatusBadge } from '@/components/ui/badge';
import type { ExpandedActivity, FreeBusyResult } from '@/lib/scheduling/types';

interface DashboardData {
  name: string;
  activities: ExpandedActivity[];
  freeBusy: FreeBusyResult | null;
  unscheduledCount: number;
}

export function DashboardView() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const end = new Date(start);
        end.setDate(end.getDate() + 1);

        const [meRes, itinRes, tasksRes] = await Promise.all([
          fetch('/api/v1/me'),
          fetch(
            `/api/v1/itinerary?from=${encodeURIComponent(start.toISOString())}&to=${encodeURIComponent(end.toISOString())}`,
          ),
          fetch('/api/v1/tasks?unscheduled=true'),
        ]);

        if (!meRes.ok || !itinRes.ok) {
          setData(null);
          return;
        }

        const meJson = (await meRes.json()) as { profile?: { display_name?: string } };
        const itinJson = (await itinRes.json()) as {
          activities: ExpandedActivity[];
          free_busy: FreeBusyResult;
        };
        const tasksJson = tasksRes.ok
          ? ((await tasksRes.json()) as { tasks: unknown[] })
          : { tasks: [] };

        setData({
          name: meJson.profile?.display_name ?? 'there',
          activities: itinJson.activities ?? [],
          freeBusy: itinJson.free_busy ?? null,
          unscheduledCount: tasksJson.tasks?.length ?? 0,
        });
      } catch {
        setData(null);
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  const todayLabel = new Date().toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const completedCount =
    data?.activities.filter((a) => a.status === 'completed').length ?? 0;
  const totalCount = data?.activities.length ?? 0;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const nowMs = Date.now();
  const nextActivity = data?.activities.find(
    (a) => a.status === 'planned' && Date.parse(a.end_at) > nowMs,
  );

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <p className="text-sm text-muted">{todayLabel}</p>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          {data ? `Hello, ${data.name}` : 'Personal Itinerary'}
        </h1>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs font-medium text-muted">Daily progress</p>
          <p className="mt-1 text-2xl font-semibold text-ink">
            {completedCount}/{totalCount}
          </p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-canvas">
            <div
              className="h-full rounded-full bg-brand transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="flex items-center gap-1 text-xs font-medium text-muted">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Free time today
          </p>
          <p className="mt-1 text-2xl font-semibold text-ink">
            {data?.freeBusy
              ? `${Math.round((data.freeBusy.total_free_minutes / 60) * 10) / 10}h`
              : '—'}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs font-medium text-muted">Unscheduled tasks</p>
          <p className="mt-1 text-2xl font-semibold text-ink">
            {data ? data.unscheduledCount : '—'}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">
          Loading today&apos;s plan...
        </div>
      ) : !data ? (
        <section className="rounded-xl border border-border bg-surface p-6">
          <h2 className="text-base font-semibold text-ink">Start planning your day</h2>
          <p className="mt-1 text-sm text-muted">
            Connect your Supabase account and sign in to view your live itinerary, free time, and tasks.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/itinerary"
              className="inline-flex min-h-[44px] items-center rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover"
            >
              Open Itinerary
            </Link>
            <Link
              href="/tasks"
              className="inline-flex min-h-[44px] items-center rounded-lg border border-border bg-surface px-4 text-sm font-medium text-ink hover:bg-canvas"
            >
              Add Tasks
            </Link>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <section className="space-y-3 rounded-xl border border-border bg-surface p-5 lg:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
                <CalendarDays className="h-4 w-4 text-brand" aria-hidden="true" />
                Today&apos;s timeline
              </h2>
              <Link href="/itinerary" className="text-xs font-medium text-brand hover:underline">
                View all
              </Link>
            </div>

            {data.activities.length === 0 ? (
              <p className="text-sm text-muted">
                Nothing scheduled today yet. Add a commitment or schedule one of your tasks.
              </p>
            ) : (
              <ul className="space-y-2">
                {data.activities.map((act) => (
                  <li
                    key={`${act.id}-${act.original_start_at}`}
                    className="flex items-center justify-between rounded-lg border border-border p-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">{act.title}</p>
                      <p className="text-xs text-muted">
                        {new Date(act.start_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        –{' '}
                        {new Date(act.end_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                    <StatusBadge tone={act.is_fixed ? 'fixed' : 'flexible'}>
                      {act.is_fixed ? 'Fixed' : 'Flexible'}
                    </StatusBadge>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-4">
            <div className="rounded-xl border border-border bg-surface p-5">
              <h2 className="text-sm font-semibold text-ink">Next up</h2>
              {nextActivity ? (
                <div className="mt-2">
                  <p className="font-medium text-ink">{nextActivity.title}</p>
                  <p className="text-xs text-muted">
                    Starts at{' '}
                    {new Date(nextActivity.start_at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-muted">No upcoming activities left today.</p>
              )}
            </div>

            <div className="rounded-xl border border-border bg-surface p-5">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                <Sparkles className="h-4 w-4 text-brand" aria-hidden="true" />
                AI Planning Assistant
              </h2>
              <p className="mt-1 text-xs text-muted">
                Arrives in Phase 3 to turn your tasks and free slots into approved schedules.
              </p>
              <Link
                href="/assistant"
                className="mt-3 inline-flex min-h-[40px] items-center rounded-lg border border-border px-3 text-xs font-medium text-ink hover:bg-canvas"
              >
                Open Assistant
              </Link>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
