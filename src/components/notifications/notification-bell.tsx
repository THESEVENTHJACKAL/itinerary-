'use client';

import { useCallback, useEffect, useState } from 'react';
import { Bell, Check } from 'lucide-react';

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  scheduled_for: string;
  read_at: string | null;
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/notifications');
      if (!res.ok) return;
      const json = (await res.json()) as {
        notifications: NotificationItem[];
        unread_count: number;
      };
      setItems(json.notifications ?? []);
      setUnreadCount(json.unread_count ?? 0);
    } catch {
      // Silent when offline or unauthenticated
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function markRead(id: string) {
    await fetch(`/api/v1/notifications/${id}/read`, { method: 'POST' });
    void load();
  }

  async function markAllRead() {
    await fetch('/api/v1/notifications/read-all', { method: 'POST' });
    void load();
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) void load();
        }}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        className="relative flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-12 z-40 w-80 rounded-xl border border-border bg-surface p-3 shadow-lg md:left-0 md:right-auto"
        >
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="text-sm font-semibold text-ink">Notifications</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="text-xs font-medium text-brand hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted">You&apos;re all caught up.</p>
          ) : (
            <ul className="mt-2 max-h-72 space-y-1.5 overflow-y-auto">
              {items.map((n) => (
                <li
                  key={n.id}
                  className={`rounded-lg border p-2.5 text-xs ${
                    n.read_at ? 'border-border bg-surface text-muted' : 'border-blue-200 bg-brand-soft/40 text-ink'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{n.title}</p>
                      <p className="mt-0.5 text-muted">{n.body}</p>
                    </div>
                    {!n.read_at && (
                      <button
                        type="button"
                        onClick={() => void markRead(n.id)}
                        aria-label="Mark as read"
                        className="rounded p-1 text-brand hover:bg-brand-soft"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
