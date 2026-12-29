import { cn } from '@/lib/utils';

export function StatusBadge({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'brand' | 'fixed' | 'flexible' | 'warning' | 'danger' | 'success';
  className?: string;
}) {
  const styles: Record<string, string> = {
    neutral: 'border-border bg-canvas text-muted',
    brand: 'border-blue-200 bg-brand-soft text-brand',
    fixed: 'border-slate-300 bg-slate-900 text-white',
    flexible: 'border-sky-200 bg-sky-50 text-sky-800',
    warning: 'border-amber-300 bg-amber-50 text-warning',
    danger: 'border-red-300 bg-red-50 text-danger',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
        styles[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
