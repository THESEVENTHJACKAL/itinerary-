import { cn } from '@/lib/utils';

export function PhasePlaceholder({
  title,
  description,
  phase,
  className,
}: {
  title: string;
  description: string;
  phase: string;
  className?: string;
}) {
  return (
    <div className={cn('space-y-4', className)}>
      <header className="space-y-1">
        <span className="inline-flex items-center rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-muted">
          {phase}
        </span>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
        <p className="text-sm text-muted">{description}</p>
      </header>
      <section className="rounded-xl border border-dashed border-border bg-surface p-6 text-sm text-muted">
        Database schema, RLS policies, and API foundation are scaffolded. Ready for feature
        implementation in this phase.
      </section>
    </div>
  );
}
