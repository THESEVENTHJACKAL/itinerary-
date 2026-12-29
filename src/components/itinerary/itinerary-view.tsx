'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Lock,
  Plus,
  Search,
} from 'lucide-react';
import { ActivityModal } from './activity-modal';
import { StatusBadge } from '@/components/ui/badge';
import { useOnlineStatus } from '@/lib/hooks/use-online-status';
import { detectConflicts } from '@/lib/scheduling/conflicts';
import type { ExpandedActivity, FreeBusyResult } from '@/lib/scheduling/types';
import { cn } from '@/lib/utils';

type ViewMode = 'day' | 'week' | 'month' | 'agenda';

interface ItineraryResponse {
  timezone: string;
  activities: ExpandedActivity[];
  free_busy: FreeBusyResult;
}

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function formatDayKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ItineraryView() {
  const online = useOnlineStatus();
  const [view, setView] = useState<ViewMode>('agenda');
  const [anchorDate, setAnchorDate] = useState(() => startOfLocalDay(new Date()));
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [data, setData] = useState<ItineraryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState<ExpandedActivity | null>(null);

  // Switch default view to week on desktop screens
  useEffect(() => {
    if (window.innerWidth >= 1024) {
      setView('week');
    }
  }, []);

  const range = useMemo(() => {
    const start = new Date(anchorDate);
    const end = new Date(anchorDate);
    if (view === 'day') {
      end.setDate(end.getDate() + 1);
    } else if (view === 'week' || view === 'agenda') {
      const dow = start.getDay();
      const diffToMon = dow === 0 ? -6 : 1 - dow;
      start.setDate(start.getDate() + diffToMon);
      end.setTime(start.getTime());
      end.setDate(end.getDate() + 7);
    } else {
      start.setDate(1);
      end.setFullYear(start.getFullYear(), start.getMonth() + 1, 1);
    }
    return { from: start, to: end };
  }, [anchorDate, view]);

  const loadItinerary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        from: range.from.toISOString(),
        to: range.to.toISOString(),
      });
      if (categoryFilter) qs.set('category', categoryFilter);
      if (search.trim()) qs.set('q', search.trim());

      const res = await fetch(`/api/v1/itinerary?${qs.toString()}`);
      if (res.status === 401) {
        setError('Sign in to view your saved itinerary.');
        setData(null);
        return;
      }
      if (!res.ok) {
        setError('Could not load itinerary.');
        return;
      }
      const json = (await res.json()) as ItineraryResponse;
      setData(json);
    } catch {
      setError('Unable to reach server. Check your connection.');
    } finally {
      setLoading(false);
    }
  }, [range.from, range.to, categoryFilter, search]);

  useEffect(() => {
    void loadItinerary();
  }, [loadItinerary]);

  function stepRange(dir: -1 | 1) {
    const next = new Date(anchorDate);
    if (view === 'day') next.setDate(next.getDate() + dir);
    else if (view === 'month') next.setMonth(next.getMonth() + dir);
    else next.setDate(next.getDate() + dir * 7);
    setAnchorDate(next);
  }

  async function toggleComplete(act: ExpandedActivity) {
    const nextStatus = act.status === 'completed' ? 'planned' : 'completed';
    await fetch(`/api/v1/activities/${act.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: nextStatus,
        occurrence_start_at: act.is_recurring_instance ? act.original_start_at : undefined,
      }),
    });
    void loadItinerary();
  }

  const groupedByDay = useMemo(() => {
    const map = new Map<string, ExpandedActivity[]>();
    for (const act of data?.activities ?? []) {
      const key = formatDayKey(new Date(act.start_at));
      const list = map.get(key) ?? [];
      list.push(act);
      map.set(key, list);
    }
    return map;
  }, [data?.activities]);

  const conflictIds = useMemo(() => {
    const acts = data?.activities ?? [];
    const flagged = new Set<string>();
    for (const act of acts) {
      const found = detectConflicts(
        {
          start_at: act.start_at,
          end_at: act.end_at,
          allow_overlap: act.allow_overlap,
          exclude_activity_id: act.id,
        },
        acts,
      );
      if (
        found.some(
          (c) => c.severity === 'HARD_FIXED_OVERLAP' || c.severity === 'SOFT_FLEXIBLE_OVERLAP',
        )
      ) {
        flagged.add(`${act.id}-${act.original_start_at}`);
      }
    }
    return flagged;
  }, [data?.activities]);

  const daysInView = useMemo(() => {
    const out: Date[] = [];
    const cursor = new Date(range.from);
    while (cursor < range.to) {
      out.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
    return out;
  }, [range.from, range.to]);

  const rangeLabel = useMemo(() => {
    if (view === 'day') {
      return range.from.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
    }
    if (view === 'month') {
      return range.from.toLocaleDateString([], { month: 'long', year: 'numeric' });
    }
    const last = new Date(range.to.getTime() - 86_400_000);
    return `${range.from.toLocaleDateString([], { month: 'short', day: 'numeric' })} – ${last.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}`;
  }, [view, range]);

  return (
    <div className="space-y-4">
      {!online && (
        <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-warning">
          You&apos;re offline — viewing your last loaded schedule. Editing will resume when connected.
        </div>
      )}

      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Itinerary</h1>
          <p className="text-sm text-muted">
            {rangeLabel}
            {data?.free_busy ? ` · ${Math.round(data.free_busy.total_free_minutes / 60 * 10) / 10}h free` : ''}
          </p>
        </div>

        <button
          type="button"
          disabled={!online}
          onClick={() => {
            setSelectedActivity(null);
            setModalOpen(true);
          }}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add activity
        </button>
      </header>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => stepRange(-1)}
            aria-label="Previous period"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border text-ink hover:bg-canvas"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(startOfLocalDay(new Date()))}
            className="h-9 rounded-lg border border-border px-3 text-xs font-medium text-ink hover:bg-canvas"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => stepRange(1)}
            aria-label="Next period"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border text-ink hover:bg-canvas"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div role="tablist" aria-label="Calendar view" className="flex items-center gap-1 rounded-lg bg-canvas p-1">
          {(['day', 'week', 'month', 'agenda'] as ViewMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={view === mode}
              onClick={() => setView(mode)}
              className={cn(
                'rounded-md px-2.5 py-1.5 text-xs font-medium capitalize transition-colors',
                view === mode ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
              )}
            >
              {mode}
            </button>
          ))}
        </div>

        <div className="flex flex-1 flex-wrap items-center justify-end gap-2 sm:flex-initial">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search..."
              aria-label="Search itinerary"
              className="h-9 w-40 rounded-lg border border-border bg-surface pl-8 pr-2 text-xs text-ink"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="h-9 rounded-lg border border-border bg-surface px-2 text-xs text-ink"
          >
            <option value="">All categories</option>
            <option value="work">Work</option>
            <option value="study">Study</option>
            <option value="personal">Personal</option>
            <option value="appointment">Appointment</option>
            <option value="errand">Errand</option>
            <option value="health_fitness">Health &amp; fitness</option>
            <option value="family_social">Family &amp; social</option>
            <option value="rest">Rest</option>
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-danger">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted">
          Loading itinerary...
        </div>
      ) : view === 'month' ? (
        <div className="grid grid-cols-7 gap-1 rounded-xl border border-border bg-surface p-2">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d} className="px-2 py-1 text-center text-[11px] font-medium text-muted">
              {d}
            </div>
          ))}
          {Array.from({ length: daysInView[0]?.getDay() ?? 0 }).map((_, idx) => (
            <div key={`pad-${idx}`} className="min-h-[76px] rounded-lg bg-canvas/50" />
          ))}
          {daysInView.map((day) => {
            const key = formatDayKey(day);
            const items = groupedByDay.get(key) ?? [];
            const isToday = key === formatDayKey(new Date());
            return (
              <div
                key={key}
                className={cn(
                  'min-h-[76px] rounded-lg border p-1.5',
                  isToday ? 'border-brand bg-brand-soft/40' : 'border-border',
                )}
              >
                <div className={cn('text-xs font-medium', isToday ? 'text-brand' : 'text-ink')}>
                  {day.getDate()}
                </div>
                <div className="mt-1 space-y-0.5">
                  {items.slice(0, 3).map((act) => (
                    <button
                      key={`${act.id}-${act.original_start_at}`}
                      type="button"
                      onClick={() => {
                        setSelectedActivity(act);
                        setModalOpen(true);
                      }}
                      className={cn(
                        'block w-full truncate rounded px-1 py-0.5 text-left text-[10px] font-medium',
                        act.is_fixed ? 'bg-slate-900 text-white' : 'bg-sky-100 text-sky-900',
                      )}
                    >
                      {act.title}
                    </button>
                  ))}
                  {items.length > 3 && (
                    <div className="text-[10px] text-muted">+{items.length - 3} more</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : view === 'week' ? (
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-7">
          {daysInView.map((day) => {
            const key = formatDayKey(day);
            const items = groupedByDay.get(key) ?? [];
            const isToday = key === formatDayKey(new Date());
            return (
              <section
                key={key}
                className={cn(
                  'rounded-xl border bg-surface p-2.5',
                  isToday ? 'border-brand' : 'border-border',
                )}
              >
                <h2 className={cn('text-xs font-semibold', isToday ? 'text-brand' : 'text-ink')}>
                  {day.toLocaleDateString([], { weekday: 'short', day: 'numeric' })}
                </h2>
                <div className="mt-2 space-y-1.5">
                  {items.length === 0 ? (
                    <p className="text-[11px] text-muted">Open</p>
                  ) : (
                    items.map((act) => {
                      const hasConflict = conflictIds.has(`${act.id}-${act.original_start_at}`);
                      return (
                        <button
                          key={`${act.id}-${act.original_start_at}`}
                          type="button"
                          onClick={() => {
                            setSelectedActivity(act);
                            setModalOpen(true);
                          }}
                          className={cn(
                            'w-full rounded-lg border p-2 text-left text-xs transition-colors',
                            act.is_fixed
                              ? 'border-slate-300 bg-slate-50'
                              : 'border-sky-200 bg-sky-50/60',
                            act.status === 'completed' && 'opacity-60 line-through',
                          )}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-medium text-ink">{formatTime(act.start_at)}</span>
                            {hasConflict && (
                              <AlertTriangle className="h-3.5 w-3.5 text-warning" aria-label="Conflict" />
                            )}
                          </div>
                          <div className="mt-0.5 truncate font-medium text-ink">{act.title}</div>
                        </button>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        /* Day & Agenda list views */
        <div className="space-y-4">
          {(data?.activities.length ?? 0) === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center">
              <p className="text-sm font-medium text-ink">No activities scheduled in this range</p>
              <p className="mt-1 text-xs text-muted">
                Add a fixed commitment or flexible task block to start building your timeline.
              </p>
            </div>
          ) : (
            daysInView
              .filter((day) => view === 'day' || (groupedByDay.get(formatDayKey(day))?.length ?? 0) > 0)
              .map((day) => {
                const key = formatDayKey(day);
                const items = groupedByDay.get(key) ?? [];
                return (
                  <section key={key} className="space-y-2">
                    <h2 className="text-sm font-semibold text-ink">
                      {day.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}
                    </h2>
                    {items.length === 0 ? (
                      <p className="rounded-xl border border-border bg-surface p-4 text-xs text-muted">
                        No scheduled items for this day.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {items.map((act) => {
                          const hasConflict = conflictIds.has(`${act.id}-${act.original_start_at}`);
                          return (
                            <li
                              key={`${act.id}-${act.original_start_at}`}
                              className="flex items-start gap-3 rounded-xl border border-border bg-surface p-3"
                            >
                              <button
                                type="button"
                                onClick={() => void toggleComplete(act)}
                                aria-label={
                                  act.status === 'completed'
                                    ? `Mark ${act.title} incomplete`
                                    : `Mark ${act.title} complete`
                                }
                                className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
                              >
                                {act.status === 'completed' ? (
                                  <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                                ) : (
                                  <Circle className="h-5 w-5" aria-hidden="true" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedActivity(act);
                                  setModalOpen(true);
                                }}
                                className="min-w-0 flex-1 text-left"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={cn(
                                      'text-sm font-semibold text-ink',
                                      act.status === 'completed' && 'line-through opacity-60',
                                    )}
                                  >
                                    {act.title}
                                  </span>
                                  {act.is_fixed ? (
                                    <StatusBadge tone="fixed">
                                      <Lock className="h-3 w-3" aria-hidden="true" />
                                      Fixed
                                    </StatusBadge>
                                  ) : (
                                    <StatusBadge tone="flexible">Flexible</StatusBadge>
                                  )}
                                  {hasConflict && (
                                    <StatusBadge tone="warning">
                                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                      Conflict
                                    </StatusBadge>
                                  )}
                                </div>
                                <p className="mt-0.5 text-xs text-muted">
                                  {formatTime(act.start_at)} – {formatTime(act.end_at)} · {act.category.replace('_', ' ')}
                                  {act.location ? ` · ${act.location}` : ''}
                                </p>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                );
              })
          )}
        </div>
      )}

      <ActivityModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={() => void loadItinerary()}
        initialActivity={selectedActivity}
        defaultDate={formatDayKey(anchorDate)}
      />
    </div>
  );
}
