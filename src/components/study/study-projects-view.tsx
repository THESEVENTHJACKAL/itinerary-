'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Plus } from 'lucide-react';
import { StatusBadge } from '@/components/ui/badge';

interface StudyProjectRow {
  id: string;
  name: string;
  goal_description: string | null;
  target_date: string | null;
  preferred_session_minutes: number;
  daily_study_cap_minutes: number;
  status: 'active' | 'completed' | 'archived';
  study_documents?: { id: string; processing_status: string }[];
  study_topics?: { id: string; status: string }[];
}

export function StudyProjectsView() {
  const [projects, setProjects] = useState<StudyProjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [sessionMin, setSessionMin] = useState(60);
  const [dailyCap, setDailyCap] = useState(180);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/study/projects');
      if (res.status === 401) {
        setError('Sign in to access your study projects.');
        return;
      }
      if (!res.ok) {
        setError('Failed to load study projects.');
        return;
      }
      const json = (await res.json()) as { projects: StudyProjectRow[] };
      setProjects(json.projects ?? []);
    } catch {
      setError('Unable to reach server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);

    const res = await fetch('/api/v1/study/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name.trim(),
        goal_description: goal.trim() || null,
        target_date: targetDate || null,
        preferred_session_minutes: sessionMin,
        daily_study_cap_minutes: dailyCap,
      }),
    });

    if (!res.ok) {
      setError('Could not create study project.');
      return;
    }

    setName('');
    setGoal('');
    setTargetDate('');
    void load();
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-ink">
          <BookOpen className="h-5 w-5 text-brand" aria-hidden="true" />
          Study Planner
        </h1>
        <p className="text-sm text-muted">
          Upload PDF, DOCX, or TXT materials, review extracted topics, and build a realistic study plan around your itinerary.
        </p>
      </header>

      <form
        onSubmit={handleCreate}
        className="space-y-3 rounded-xl border border-border bg-surface p-5"
      >
        <h2 className="text-sm font-semibold text-ink">New study project</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Course or exam name (e.g. Biology Midterm)"
            aria-label="Study project name"
            className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
          />
          <input
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            aria-label="Target date"
            className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
          />
          <input
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="Goal (optional)"
            aria-label="Goal description"
            className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink sm:col-span-2"
          />
          <label className="space-y-1 text-xs text-muted">
            <span>Preferred session (min)</span>
            <input
              type="number"
              min={15}
              max={240}
              value={sessionMin}
              onChange={(e) => setSessionMin(Number(e.target.value) || 60)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
            />
          </label>
          <label className="space-y-1 text-xs text-muted">
            <span>Daily study cap (min)</span>
            <input
              type="number"
              min={15}
              max={720}
              value={dailyCap}
              onChange={(e) => setDailyCap(Number(e.target.value) || 180)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
            />
          </label>
        </div>
        <button
          type="submit"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create project
        </button>
      </form>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-danger">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-muted">Loading study projects...</p>
      ) : projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center text-sm text-muted">
          No study projects yet. Create one above to upload learning materials.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {projects.map((p) => {
            const docCount = p.study_documents?.length ?? 0;
            const totalTopics = p.study_topics?.length ?? 0;
            const doneTopics = p.study_topics?.filter((t) => t.status === 'completed').length ?? 0;
            return (
              <Link
                key={p.id}
                href={`/study/${p.id}`}
                className="block rounded-xl border border-border bg-surface p-5 transition-colors hover:border-brand"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-semibold text-ink">{p.name}</h3>
                  <StatusBadge tone="brand">{p.status}</StatusBadge>
                </div>
                {p.goal_description && (
                  <p className="mt-1 line-clamp-2 text-xs text-muted">{p.goal_description}</p>
                )}
                <p className="mt-3 text-xs text-muted">
                  {docCount} doc{docCount === 1 ? '' : 's'} · {doneTopics}/{totalTopics} topics completed
                  {p.target_date ? ` · Target ${p.target_date}` : ''}
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
