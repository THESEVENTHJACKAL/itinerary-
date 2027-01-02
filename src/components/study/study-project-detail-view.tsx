'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CalendarCheck,
  Check,
  FileText,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { StatusBadge } from '@/components/ui/badge';
import type { Priority } from '@/lib/scheduling/types';
import type { LearningResourceType } from '@/lib/study/schemas';
import type { ScheduleProposal } from '@/lib/validation/schemas';

interface StudyDoc {
  id: string;
  file_name: string;
  processing_status: string;
  error_code: string | null;
  extraction_error: string | null;
  page_count: number | null;
}

interface StudyTopic {
  id: string;
  title: string;
  subject: string | null;
  estimated_duration_minutes: number;
  priority: Priority;
  status: 'not_started' | 'in_progress' | 'completed';
  is_user_confirmed: boolean;
}

interface StudySession {
  id: string;
  start_at: string;
  end_at: string;
  status: 'planned' | 'completed' | 'missed' | 'rescheduled';
}

interface LearningResource {
  id: string;
  resource_type: LearningResourceType;
  title: string;
  grounding_status: string;
  content: { items?: { prompt: string; answer?: string }[]; notes?: string | null };
  source_references: { file_name?: string; page_start?: number | null }[];
}

export function StudyProjectDetailView({ projectId }: { projectId: string }) {
  const [projectName, setProjectName] = useState('Study project');
  const [docs, setDocs] = useState<StudyDoc[]>([]);
  const [topics, setTopics] = useState<StudyTopic[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [resources, setResources] = useState<LearningResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicMin, setNewTopicMin] = useState(45);
  const [proposalId, setProposalId] = useState<string | null>(null);
  const [proposal, setProposal] = useState<ScheduleProposal | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/study/projects/${projectId}`);
      if (!res.ok) {
        setError('Could not load study project.');
        return;
      }
      const json = (await res.json()) as {
        project: { name: string };
        documents: StudyDoc[];
        topics: StudyTopic[];
        sessions: StudySession[];
        resources: LearningResource[];
      };
      setProjectName(json.project.name);
      setDocs(json.documents ?? []);
      setTopics(json.topics ?? []);
      setSessions(json.sessions ?? []);
      setResources(json.resources ?? []);
    } catch {
      setError('Unable to reach server.');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    setStatusMsg(null);

    try {
      const initRes = await fetch(`/api/v1/study/projects/${projectId}/documents/init-upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          file_name: file.name,
          mime_type: file.type || 'text/plain',
          file_size_bytes: file.size,
        }),
      });
      const initJson = (await initRes.json()) as {
        document?: { id: string };
        upload_url?: string;
        error?: { message?: string };
      };
      if (!initRes.ok || !initJson.upload_url || !initJson.document) {
        setError(initJson.error?.message ?? 'Could not start document upload.');
        return;
      }

      const putRes = await fetch(initJson.upload_url, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });
      if (!putRes.ok) {
        setError('Failed to upload file bytes to storage.');
        return;
      }

      await fetch(`/api/v1/study/documents/${initJson.document.id}/finalize`, {
        method: 'POST',
      });
      setStatusMsg('Document uploaded and queued for text extraction.');
      void load();
    } catch {
      setError('Upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function addTopic(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!newTopicTitle.trim()) return;
    const res = await fetch(`/api/v1/study/projects/${projectId}/topics`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newTopicTitle.trim(),
        estimated_duration_minutes: newTopicMin,
      }),
    });
    if (res.ok) {
      setNewTopicTitle('');
      void load();
    }
  }

  async function confirmAllTopics() {
    const res = await fetch(`/api/v1/study/projects/${projectId}/topics/confirm`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topics: topics.map((t, idx) => ({
          id: t.id,
          title: t.title,
          subject: t.subject,
          estimated_duration_minutes: t.estimated_duration_minutes,
          priority: t.priority,
          is_user_confirmed: true,
          sort_order: idx,
        })),
      }),
    });
    if (res.ok) {
      setStatusMsg('Topics confirmed.');
      void load();
    }
  }

  async function generateStudyPlan() {
    setError(null);
    setStatusMsg(null);
    const res = await fetch(`/api/v1/study/projects/${projectId}/generate-plan`, {
      method: 'POST',
    });
    const json = (await res.json()) as {
      proposal_id?: string | null;
      proposal?: ScheduleProposal;
      error?: { message?: string };
    };
    if (!res.ok) {
      setError(json.error?.message ?? 'Could not generate study plan.');
      return;
    }
    setProposalId(json.proposal_id ?? null);
    setProposal(json.proposal ?? null);
  }

  async function approvePlan() {
    if (!proposalId) return;
    const res = await fetch(`/api/v1/ai/proposals/${proposalId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (!res.ok) {
      setError('Failed to approve study plan.');
      return;
    }
    setProposal(null);
    setProposalId(null);
    setStatusMsg('Study plan approved! Sessions are now on your main itinerary.');
    void load();
  }

  async function generateResource(resourceType: LearningResourceType) {
    setError(null);
    setStatusMsg(null);
    const res = await fetch(`/api/v1/study/projects/${projectId}/resources/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resource_type: resourceType }),
    });
    const json = (await res.json()) as { error?: { message?: string } };
    if (!res.ok) {
      setError(json.error?.message ?? 'Could not generate learning resource.');
      return;
    }
    setStatusMsg(`Generated ${resourceType.replace('_', ' ')} from your uploaded documents.`);
    void load();
  }

  async function markSession(sessionId: string, status: 'completed' | 'missed') {
    await fetch(`/api/v1/study/sessions/${sessionId}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    void load();
  }

  if (loading) return <p className="text-sm text-muted">Loading study project...</p>;

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Link href="/study" className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Study Planner
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{projectName}</h1>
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

      {/* Documents */}
      <section className="space-y-3 rounded-xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-ink">Study documents (PDF, DOCX, TXT)</h2>
          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg bg-brand px-3 text-xs font-medium text-white hover:bg-brand-hover">
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            {uploading ? 'Uploading...' : 'Upload document'}
            <input
              type="file"
              accept=".pdf,.docx,.txt"
              onChange={(e) => void handleFileUpload(e)}
              disabled={uploading}
              className="sr-only"
            />
          </label>
        </div>

        {docs.length === 0 ? (
          <p className="text-sm text-muted">No documents uploaded yet.</p>
        ) : (
          <ul className="space-y-2">
            {docs.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 truncate font-medium text-ink">
                    <FileText className="h-4 w-4 text-muted" aria-hidden="true" />
                    {d.file_name}
                  </p>
                  {d.extraction_error && (
                    <p className="mt-0.5 text-xs text-danger">{d.extraction_error}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    tone={
                      d.processing_status === 'processed'
                        ? 'success'
                        : d.processing_status === 'failed'
                          ? 'danger'
                          : 'warning'
                    }
                  >
                    {d.processing_status}
                  </StatusBadge>
                  {d.processing_status === 'failed' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/v1/study/documents/${d.id}/retry`, { method: 'POST' });
                        void load();
                      }}
                      aria-label="Retry extraction"
                      className="rounded p-1.5 text-muted hover:bg-canvas hover:text-ink"
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/v1/study/documents/${d.id}`, { method: 'DELETE' });
                      void load();
                    }}
                    aria-label={`Delete ${d.file_name}`}
                    className="rounded p-1.5 text-muted hover:bg-red-50 hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Topics */}
      <section className="space-y-3 rounded-xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-ink">Extracted &amp; custom topics</h2>
          <div className="flex flex-wrap gap-2">
            {topics.some((t) => !t.is_user_confirmed) && (
              <button
                type="button"
                onClick={() => void confirmAllTopics()}
                className="min-h-[38px] rounded-lg border border-border px-3 text-xs font-medium text-ink hover:bg-canvas"
              >
                Confirm all topics
              </button>
            )}
            <button
              type="button"
              onClick={() => void generateStudyPlan()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-brand px-3 text-xs font-medium text-white hover:bg-brand-hover"
            >
              <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Generate study plan
            </button>
          </div>
        </div>

        <form onSubmit={addTopic} className="flex flex-wrap gap-2">
          <input
            value={newTopicTitle}
            onChange={(e) => setNewTopicTitle(e.target.value)}
            placeholder="Add a topic manually..."
            className="flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
          />
          <input
            type="number"
            min={10}
            max={600}
            value={newTopicMin}
            onChange={(e) => setNewTopicMin(Number(e.target.value) || 45)}
            aria-label="Estimated minutes"
            className="w-24 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
          />
          <button
            type="submit"
            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-border px-3 text-xs font-medium text-ink hover:bg-canvas"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </button>
        </form>

        {topics.length === 0 ? (
          <p className="text-sm text-muted">No topics yet.</p>
        ) : (
          <ul className="space-y-2">
            {topics.map((t) => (
              <li key={t.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
                <div>
                  <p className="font-medium text-ink">{t.title}</p>
                  <p className="text-xs text-muted">
                    {t.estimated_duration_minutes} min · {t.priority}
                  </p>
                </div>
                <StatusBadge tone={t.is_user_confirmed ? 'success' : 'warning'}>
                  {t.is_user_confirmed ? 'Confirmed' : 'Needs review'}
                </StatusBadge>
              </li>
            ))}
          </ul>
        )}

        {proposal && (
          <div className="space-y-3 rounded-xl border border-dashed border-brand bg-brand-soft/40 p-4 text-sm">
            <p className="font-medium text-ink">{proposal.summary}</p>
            <ul className="space-y-1 text-xs text-muted">
              {proposal.items.map((item, i) => (
                <li key={i}>
                  {item.action === 'create_activity' && (
                    <span>
                      <strong className="text-ink">{item.title}</strong> —{' '}
                      {new Date(item.start_at).toLocaleString([], {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {proposalId && (
              <button
                type="button"
                onClick={() => void approvePlan()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-brand px-4 text-xs font-medium text-white hover:bg-brand-hover"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Approve &amp; add to itinerary
              </button>
            )}
          </div>
        )}
      </section>

      {/* Scheduled Sessions */}
      {sessions.length > 0 && (
        <section className="space-y-3 rounded-xl border border-border bg-surface p-5">
          <h2 className="text-base font-semibold text-ink">Scheduled study sessions</h2>
          <ul className="space-y-2">
            {sessions.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm">
                <span>
                  {new Date(s.start_at).toLocaleString([], {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <div className="flex items-center gap-2">
                  <StatusBadge tone={s.status === 'completed' ? 'success' : s.status === 'missed' ? 'danger' : 'brand'}>
                    {s.status}
                  </StatusBadge>
                  {s.status === 'planned' && (
                    <>
                      <button
                        type="button"
                        onClick={() => void markSession(s.id, 'completed')}
                        className="rounded border border-border px-2 py-1 text-xs hover:bg-canvas"
                      >
                        Done
                      </button>
                      <button
                        type="button"
                        onClick={() => void markSession(s.id, 'missed')}
                        className="rounded border border-border px-2 py-1 text-xs text-danger hover:bg-red-50"
                      >
                        Missed
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Grounded Learning Resources */}
      <section className="space-y-3 rounded-xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-base font-semibold text-ink">
            <Sparkles className="h-4 w-4 text-brand" aria-hidden="true" />
            Learning aids (source-grounded)
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(['summary', 'flashcards', 'quiz', 'checklist'] as LearningResourceType[]).map((rt) => (
              <button
                key={rt}
                type="button"
                onClick={() => void generateResource(rt)}
                className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium capitalize text-ink hover:bg-canvas"
              >
                + {rt}
              </button>
            ))}
          </div>
        </div>

        {resources.length === 0 ? (
          <p className="text-sm text-muted">
            Generate summaries, flashcards, quizzes, or checklists grounded in your uploaded documents.
          </p>
        ) : (
          <ul className="space-y-3">
            {resources.map((r) => (
              <li key={r.id} className="rounded-lg border border-border p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-ink">{r.title}</p>
                  <StatusBadge tone={r.grounding_status === 'document_grounded' ? 'success' : 'warning'}>
                    {r.resource_type}
                  </StatusBadge>
                </div>
                {r.content.items && r.content.items.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-muted">
                    {r.content.items.slice(0, 5).map((item, idx) => (
                      <li key={idx}>
                        <strong className="text-ink">{item.prompt}</strong>
                        {item.answer ? ` — ${item.answer}` : ''}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
