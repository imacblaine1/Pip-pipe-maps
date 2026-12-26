import type {User} from 'firebase/auth';
import {LogIn, LogOut} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';

interface AccountMenuProps {
  user: User | null;
  authReady: boolean;
  syncState: 'local' | 'syncing' | 'synced' | 'error';
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function AccountMenu({
  user,
  authReady,
  syncState,
  onSignIn,
  onSignOut,
}: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutsideClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onOutsideClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!authReady) {
    return null;
  }

  if (!user) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onSignIn();
          } finally {
            setBusy(false);
          }
        }}
        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#c8c5bc] bg-white px-3 py-1.5 text-xs font-semibold text-[#1a2026] transition-colors hover:bg-[#f4f3ef] disabled:opacity-50 whitespace-nowrap shrink-0"
      >
        <LogIn className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
    );
  }

  const label = user.displayName || user.email?.split('@')[0] || 'Account';
  const initial = label.slice(0, 1).toUpperCase();
  const syncLabel =
    syncState === 'syncing'
      ? 'Syncing…'
      : syncState === 'synced'
        ? 'Cloud synced'
        : syncState === 'error'
          ? 'Sync paused · local'
          : 'Saved locally';

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Account menu for ${label}`}
        className="inline-flex min-h-[36px] items-center gap-2 rounded-lg border border-[#d4d1c9] bg-[#f8f7f4] px-2 py-1 text-xs font-semibold text-[#1a2026] transition-colors hover:bg-[#eceae3] whitespace-nowrap shrink-0"
      >
        {user.photoURL ? (
          <img
            src={user.photoURL}
            alt=""
            referrerPolicy="no-referrer"
            className="h-5 w-5 rounded-full object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#1f4e5f] text-[10px] font-bold text-white"
          >
            {initial}
          </span>
        )}
        <span className="hidden max-w-[110px] truncate sm:inline">{label}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Signed-in account details"
          className="absolute right-0 top-[calc(100%+6px)] z-50 w-64 rounded-xl border border-[#d4d1c9] bg-white p-3.5 shadow-lg"
        >
          <p className="truncate text-sm font-semibold text-[#1a2026]">{label}</p>
          {user.email && (
            <p className="mt-0.5 truncate text-xs text-[#525c66]">{user.email}</p>
          )}
          <p className="mt-2 border-t border-[#eceae3] pt-2 text-[11px] text-[#525c66]">
            Notes, routes & EV counts · {syncLabel}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onSignOut();
                setOpen(false);
              } finally {
                setBusy(false);
              }
            }}
            className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#c8c5bc] bg-white px-3 text-xs font-semibold text-[#6f2916] transition-colors hover:bg-[#fdf3f0] disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
