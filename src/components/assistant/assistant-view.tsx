'use client';

import { useState } from 'react';
import { AlertTriangle, Check, Send, Sparkles, X } from 'lucide-react';
import { StatusBadge } from '@/components/ui/badge';
import type { ValidationReport } from '@/lib/ai/validator';
import type { ScheduleProposal } from '@/lib/validation/schemas';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  proposalId?: string | null;
  proposal?: ScheduleProposal;
  validationReport?: ValidationReport;
  decision?: 'pending' | 'approved' | 'rejected';
}

const SUGGESTED_PROMPTS = [
  'Plan my day using the tasks I have not completed.',
  'Arrange my week around my existing appointments.',
  'Find two hours for focused work tomorrow.',
  'I missed an activity earlier — help reorganize my remaining day.',
];

export function AssistantView() {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [horizon, setHorizon] = useState<'day' | 'week'>('day');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndices, setSelectedIndices] = useState<Record<string, number[]>>({});

  async function submitPrompt(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setError(null);
    setLoading(true);
    const userTurnId = crypto.randomUUID();
    setTurns((prev) => [...prev, { id: userTurnId, role: 'user', content: trimmed }]);
    setInput('');

    try {
      const res = await fetch('/api/v1/ai/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversation_id: conversationId,
          message: trimmed,
          horizon,
        }),
      });

      const json = (await res.json()) as {
        conversation_id?: string;
        proposal_id?: string | null;
        proposal?: ScheduleProposal;
        validation_report?: ValidationReport;
        assistant_message?: string;
        error?: { message?: string };
      };

      if (!res.ok) {
        setError(
          json.error?.message ??
            'AI assistant is temporarily unavailable. Manual planning continues to work normally.',
        );
        return;
      }

      if (json.conversation_id) setConversationId(json.conversation_id);

      const proposalId = json.proposal_id ?? null;
      if (proposalId && json.proposal) {
        setSelectedIndices((prev) => ({
          ...prev,
          [proposalId]: json.proposal!.items.map((_, idx) => idx),
        }));
      }

      setTurns((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: json.assistant_message ?? json.proposal?.summary ?? 'Here is a proposed plan.',
          proposalId,
          proposal: json.proposal,
          validationReport: json.validation_report,
          decision: proposalId ? 'pending' : undefined,
        },
      ]);
    } catch {
      setError(
        'Could not reach the AI assistant. Manual itinerary and task management still work normally.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function decideProposal(turnId: string, proposalId: string, action: 'approve' | 'reject') {
    setError(null);
    try {
      const res = await fetch(`/api/v1/ai/proposals/${proposalId}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body:
          action === 'approve'
            ? JSON.stringify({ approved_indices: selectedIndices[proposalId] ?? [] })
            : JSON.stringify({}),
      });

      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        setError(json?.error?.message ?? `Failed to ${action} proposal.`);
        return;
      }

      setTurns((prev) =>
        prev.map((t) =>
          t.id === turnId
            ? { ...t, decision: action === 'approve' ? 'approved' : 'rejected' }
            : t,
        ),
      );
    } catch {
      setError(`Network error while trying to ${action} proposal.`);
    }
  }

  function toggleItem(proposalId: string, index: number) {
    setSelectedIndices((prev) => {
      const current = prev[proposalId] ?? [];
      const next = current.includes(index)
        ? current.filter((i) => i !== index)
        : [...current, index].sort((a, b) => a - b);
      return { ...prev, [proposalId]: next };
    });
  }

  return (
    <div className="flex flex-col space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-ink">
            <Sparkles className="h-5 w-5 text-brand" aria-hidden="true" />
            AI Assistant
          </h1>
          <p className="text-sm text-muted">
            Suggestions are always previewed here first — nothing changes in your itinerary until you approve it.
          </p>
        </div>

        <div role="tablist" aria-label="Planning horizon" className="flex rounded-lg bg-canvas p-1 border border-border">
          {(['day', 'week'] as const).map((h) => (
            <button
              key={h}
              type="button"
              role="tab"
              aria-selected={horizon === h}
              onClick={() => setHorizon(h)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize ${
                horizon === h ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              {h}
            </button>
          ))}
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-warning">
          {error}
        </div>
      )}

      {turns.length === 0 ? (
        <section className="rounded-xl border border-border bg-surface p-6">
          <h2 className="text-sm font-semibold text-ink">Try asking</h2>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SUGGESTED_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void submitPrompt(prompt)}
                className="rounded-lg border border-border bg-canvas px-3 py-2.5 text-left text-sm text-ink hover:border-brand hover:bg-brand-soft"
              >
                {prompt}
              </button>
            ))}
          </div>
        </section>
      ) : (
        <div className="space-y-4" aria-live="polite">
          {turns.map((turn) => (
            <div
              key={turn.id}
              className={
                turn.role === 'user'
                  ? 'ml-auto max-w-2xl rounded-xl bg-brand px-4 py-3 text-sm text-white'
                  : 'max-w-3xl space-y-3 rounded-xl border border-border bg-surface p-4 text-sm text-ink'
              }
            >
              <p className="whitespace-pre-line">{turn.content}</p>

              {turn.proposal && turn.proposal.items.length > 0 && (
                <div className="space-y-3 rounded-xl border border-dashed border-brand bg-brand-soft/40 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge tone="brand">Proposed changes (not saved yet)</StatusBadge>
                    {turn.decision === 'approved' && (
                      <StatusBadge tone="success">
                        <Check className="h-3 w-3" aria-hidden="true" />
                        Approved &amp; saved
                      </StatusBadge>
                    )}
                    {turn.decision === 'rejected' && (
                      <StatusBadge tone="neutral">
                        <X className="h-3 w-3" aria-hidden="true" />
                        Rejected — no changes made
                      </StatusBadge>
                    )}
                  </div>

                  {turn.validationReport && !turn.validationReport.valid && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-warning">
                      <p className="flex items-center gap-1 font-medium">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        {turn.validationReport.hard_violation_count} constraint issue(s) flagged
                      </p>
                      <ul className="mt-1 list-disc pl-4">
                        {turn.validationReport.violations.map((v, vi) => (
                          <li key={vi}>{v.message}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <ul className="space-y-2">
                    {turn.proposal.items.map((item, idx) => {
                      const title =
                        item.action === 'create_activity' ? item.title : 'Move existing activity';
                      const startIso =
                        item.action === 'create_activity' ? item.start_at : item.new_start_at;
                      const endIso =
                        item.action === 'create_activity' ? item.end_at : item.new_end_at;
                      const checked = turn.proposalId
                        ? (selectedIndices[turn.proposalId] ?? []).includes(idx)
                        : true;

                      return (
                        <li
                          key={idx}
                          className="rounded-lg border border-border bg-surface p-3 text-xs"
                        >
                          <label className="flex cursor-pointer items-start gap-2.5">
                            {turn.proposalId && turn.decision === 'pending' && (
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleItem(turn.proposalId!, idx)}
                                className="mt-0.5 h-4 w-4 rounded border-border"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-ink">{title}</p>
                              <p className="text-muted">
                                {new Date(startIso).toLocaleString([], {
                                  weekday: 'short',
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}{' '}
                                –{' '}
                                {new Date(endIso).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </p>
                              <p className="mt-1 text-ink/80">{item.reason}</p>
                            </div>
                          </label>
                        </li>
                      );
                    })}
                  </ul>

                  {turn.proposal.unscheduled.length > 0 && (
                    <div className="rounded-lg border border-border bg-surface p-3 text-xs">
                      <p className="font-semibold text-ink">Could not fit:</p>
                      <ul className="mt-1 list-disc pl-4 text-muted">
                        {turn.proposal.unscheduled.map((u, ui) => (
                          <li key={ui}>
                            <strong className="text-ink">{u.title}:</strong> {u.explanation}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {turn.proposalId && turn.decision === 'pending' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={(selectedIndices[turn.proposalId] ?? []).length === 0}
                        onClick={() => void decideProposal(turn.id, turn.proposalId!, 'approve')}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-brand px-4 text-xs font-medium text-white hover:bg-brand-hover disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Approve selected
                      </button>
                      <button
                        type="button"
                        onClick={() => void decideProposal(turn.id, turn.proposalId!, 'reject')}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-border bg-surface px-4 text-xs font-medium text-ink hover:bg-canvas"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitPrompt(input);
        }}
        className="flex gap-2 rounded-xl border border-border bg-surface p-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask AI to plan your day, find a slot, or reorganize..."
          aria-label="Message AI assistant"
          className="flex-1 bg-transparent px-3 py-2 text-sm text-ink outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send message"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">{loading ? 'Planning...' : 'Send'}</span>
        </button>
      </form>
    </div>
  );
}
