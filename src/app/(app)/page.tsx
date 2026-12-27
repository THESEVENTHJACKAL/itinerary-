import Link from 'next/link';

export default function HomePage() {
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <p className="text-sm text-muted">Today</p>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          Welcome to Personal Itinerary
        </h1>
      </header>

      <section className="rounded-xl border border-border bg-surface p-6">
        <h2 className="text-base font-semibold text-ink">Your day is clear</h2>
        <p className="mt-1 text-sm text-muted">
          Start by adding your fixed commitments and availability, then add flexible tasks or
          upload study material to generate a realistic plan.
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
          <Link
            href="/study"
            className="inline-flex min-h-[44px] items-center rounded-lg border border-border bg-surface px-4 text-sm font-medium text-ink hover:bg-canvas"
          >
            Start Study Plan
          </Link>
        </div>
      </section>
    </div>
  );
}
