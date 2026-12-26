import type {User} from 'firebase/auth';
import {
  Check,
  Copy,
  Mail,
  MessageSquare,
  RefreshCw,
  Reply,
  Send,
  Trash2,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {copyTextToClipboard} from '../lib/clipboard';
import {
  deleteCloudFeedback,
  listCloudFeedback,
  submitCloudFeedback,
  updateCloudFeedbackStatus,
} from '../lib/cloudSync';
import {
  buildFeedbackEmailBody,
  buildFeedbackMailtoHref,
  buildReplyMailtoHref,
  createFeedbackId,
  FEEDBACK_CATEGORY_OPTIONS,
  FEEDBACK_MAX_EMAIL_LEN,
  FEEDBACK_MAX_MESSAGE_LEN,
  FEEDBACK_MAX_SUBJECT_LEN,
  FEEDBACK_RECIPIENT_EMAIL,
  FEEDBACK_STATUS_LABELS,
  isFeedbackAdminEmail,
  type FeedbackCategory,
  type FeedbackEntry,
  type FeedbackStatus,
} from '../lib/feedback';

interface FeedbackPanelProps {
  user: User | null;
  isOnline: boolean;
}

export function FeedbackPanel({user, isOnline}: FeedbackPanelProps) {
  const [category, setCategory] = useState<FeedbackCategory>('suggestion');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [contactEmail, setContactEmail] = useState(() => user?.email ?? '');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);

  const [entries, setEntries] = useState<FeedbackEntry[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [entriesError, setEntriesError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const isVerified = Boolean(user && user.emailVerified);
  const isAdmin = isFeedbackAdminEmail(user?.email, Boolean(user?.emailVerified));

  useEffect(() => {
    if (user?.email && !contactEmail) {
      setContactEmail(user.email);
    }
  }, [user?.email, contactEmail]);

  const mailtoHref = useMemo(
    () =>
      buildFeedbackMailtoHref({
        category,
        subject,
        message,
        contactEmail,
        online: isOnline,
      }),
    [category, subject, message, contactEmail, isOnline],
  );

  const canSend = message.trim().length > 0;
  const canSaveToCloud = isVerified && isOnline && canSend && !submitting;

  const loadEntries = useCallback(async () => {
    if (!user || !user.emailVerified || !isOnline) {
      setEntries([]);
      setEntriesError(null);
      return;
    }
    setLoadingEntries(true);
    setEntriesError(null);
    try {
      const list = await listCloudFeedback(user.uid, isAdmin);
      setEntries(list);
    } catch {
      setEntriesError('Could not load saved feedback right now.');
    } finally {
      setLoadingEntries(false);
    }
  }, [user, isAdmin, isOnline]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const handleCopy = async (key: string, text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
    }
  };

  const handleSaveToLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) {
      setFeedbackBanner({
        kind: 'err',
        text: 'Sign in with a verified account to save feedback, or use Send via email below.',
      });
      return;
    }
    if (!isOnline) {
      setFeedbackBanner({
        kind: 'err',
        text: 'You are offline. Use Copy message or Send via email to queue it in your mail app.',
      });
      return;
    }
    const cleanMsg = message.trim();
    if (!cleanMsg) {
      setFeedbackBanner({kind: 'err', text: 'Enter a feedback message first.'});
      return;
    }
    const cleanSubject =
      subject.trim() ||
      `${FEEDBACK_CATEGORY_OPTIONS.find((c) => c.value === category)?.label ?? 'Feedback'} — pip pipe maps`;

    setSubmitting(true);
    setFeedbackBanner(null);
    try {
      const created = await submitCloudFeedback(user.uid, {
        id: createFeedbackId(),
        category,
        subject: cleanSubject,
        message: cleanMsg,
        contactEmail: contactEmail.trim() || undefined,
      });
      setEntries((prev) => [created, ...prev]);
      setSubject('');
      setMessage('');
      setFeedbackBanner({
        kind: 'ok',
        text: `Feedback saved to log for ${FEEDBACK_RECIPIENT_EMAIL}. You can also open your email app to send a copy directly.`,
      });
    } catch {
      setFeedbackBanner({
        kind: 'err',
        text: 'Could not save feedback right now. Use Send via email to deliver it directly.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (id: string, status: FeedbackStatus) => {
    setBusyId(id);
    try {
      await updateCloudFeedbackStatus(id, status);
      setEntries((prev) =>
        prev.map((item) =>
          item.id === id ? {...item, status, updatedAt: new Date().toISOString()} : item,
        ),
      );
    } catch {
      setEntriesError('Could not update feedback status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteEntry = async (id: string) => {
    setBusyId(id);
    try {
      await deleteCloudFeedback(id);
      setEntries((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setEntriesError('Could not delete feedback entry.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section aria-labelledby="feedback-heading" className="space-y-4">
      <div className="rounded-xl border border-[#d4d1c9] bg-white p-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3
              id="feedback-heading"
              className="flex items-center gap-2 text-sm font-semibold text-[#1a2026]"
            >
              <MessageSquare className="h-4 w-4 shrink-0 text-[#1f4e5f]" aria-hidden="true" />
              Send feedback
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#525c66]">
              Direct email hook:{' '}
              <a
                href={`mailto:${FEEDBACK_RECIPIENT_EMAIL}?subject=${encodeURIComponent('[pip pipe maps] Feedback')}`}
                className="font-mono font-semibold text-[#1f4e5f] underline decoration-[#1f4e5f]/40 underline-offset-2 hover:text-[#173c4a]"
              >
                {FEEDBACK_RECIPIENT_EMAIL}
              </a>
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopy('email', FEEDBACK_RECIPIENT_EMAIL)}
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-[#d4d1c9] bg-[#fbfaf7] px-2.5 text-[11px] font-semibold text-[#1a2026] hover:bg-[#eceae3]"
          >
            {copiedKey === 'email' ? (
              <Check className="h-3.5 w-3.5 text-[#1f4e5f]" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copiedKey === 'email' ? 'Copied' : 'Copy email'}
          </button>
        </div>
      </div>

      <form onSubmit={(e) => void handleSaveToLog(e)} className="space-y-3 rounded-xl border border-[#d4d1c9] bg-white p-3.5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[#39444f]">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
              className="min-h-[40px] w-full rounded-lg border border-[#c8c5bc] bg-[#fbfaf7] px-2.5 text-xs text-[#1a2026] focus:border-[#1f4e5f] focus:outline-none focus:ring-2 focus:ring-[#1f4e5f]/25"
            >
              {FEEDBACK_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[#39444f]">
              Reply-to email (optional)
            </span>
            <input
              type="email"
              value={contactEmail}
              maxLength={FEEDBACK_MAX_EMAIL_LEN}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="you@example.com"
              className="min-h-[40px] w-full rounded-lg border border-[#c8c5bc] bg-[#fbfaf7] px-2.5 text-xs text-[#1a2026] placeholder:text-[#7c8791] focus:border-[#1f4e5f] focus:outline-none focus:ring-2 focus:ring-[#1f4e5f]/25"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-[#39444f]">Subject</span>
          <input
            type="text"
            value={subject}
            maxLength={FEEDBACK_MAX_SUBJECT_LEN}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Short summary (e.g., Dallas county label overlap)"
            className="min-h-[40px] w-full rounded-lg border border-[#c8c5bc] bg-[#fbfaf7] px-2.5 text-xs text-[#1a2026] placeholder:text-[#7c8791] focus:border-[#1f4e5f] focus:outline-none focus:ring-2 focus:ring-[#1f4e5f]/25"
          />
        </label>

        <label className="block space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#39444f]">Message</span>
            <span className="font-mono text-[10px] text-[#525c66] tabular-nums">
              {message.length}/{FEEDBACK_MAX_MESSAGE_LEN}
            </span>
          </div>
          <textarea
            value={message}
            maxLength={FEEDBACK_MAX_MESSAGE_LEN}
            rows={4}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share a bug, map data note, or idea…"
            className="w-full resize-y rounded-lg border border-[#c8c5bc] bg-[#fbfaf7] px-2.5 py-2 text-xs leading-relaxed text-[#1a2026] placeholder:text-[#7c8791] focus:border-[#1f4e5f] focus:outline-none focus:ring-2 focus:ring-[#1f4e5f]/25"
          />
        </label>

        {feedbackBanner && (
          <p
            role="status"
            className={`rounded-lg border px-2.5 py-2 text-[11px] leading-snug ${
              feedbackBanner.kind === 'ok'
                ? 'border-[#1f4e5f]/30 bg-[#eef4f6] text-[#173c4a]'
                : 'border-[#7d3030]/35 bg-[#fdf3f2] text-[#6f2916]'
            }`}
          >
            {feedbackBanner.text}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {canSend ? (
            <a
              href={mailtoHref}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#1f4e5f] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#173c4a]"
            >
              <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Send via email
            </a>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex min-h-[40px] cursor-not-allowed items-center justify-center gap-1.5 rounded-lg bg-[#1f4e5f]/40 px-3.5 text-xs font-semibold text-white"
            >
              <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Send via email
            </span>
          )}

          <button
            type="submit"
            disabled={!canSaveToCloud}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#1f4e5f]/40 bg-[#eef4f6] px-3 text-xs font-semibold text-[#173c4a] transition-colors hover:bg-[#dfebee] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {submitting ? 'Saving…' : 'Save to feedback log'}
          </button>

          <button
            type="button"
            disabled={!canSend}
            onClick={() =>
              void handleCopy(
                'body',
                `To: ${FEEDBACK_RECIPIENT_EMAIL}\nSubject: ${subject.trim() || 'pip pipe maps feedback'}\n\n${buildFeedbackEmailBody({
                  category,
                  subject,
                  message,
                  contactEmail,
                  online: isOnline,
                })}`,
              )
            }
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#d4d1c9] bg-white px-3 text-xs font-semibold text-[#1a2026] transition-colors hover:bg-[#f4f3ef] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {copiedKey === 'body' ? (
              <Check className="h-3.5 w-3.5 text-[#1f4e5f]" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copiedKey === 'body' ? 'Copied' : 'Copy message'}
          </button>
        </div>

        <p className="text-[11px] leading-snug text-[#525c66]">
          {!isVerified
            ? 'Email works anytime without signing in. Sign in with Google to save and track entries in the feedback log.'
            : !isOnline
              ? 'Offline right now: use Send via email or Copy message to send when connected.'
              : '“Send via email” opens your default mail app addressed to ianmcculloch1994@gmail.com; “Save to feedback log” also stores a private copy here.'}
        </p>
      </form>

      {isVerified && isOnline && (
        <div className="space-y-2 rounded-xl border border-[#d4d1c9] bg-white p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-[#1a2026]">
              {isAdmin ? 'Feedback inbox' : 'Your saved feedback'} ({entries.length})
            </h4>
            <button
              type="button"
              onClick={() => void loadEntries()}
              disabled={loadingEntries}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#d4d1c9] bg-[#fbfaf7] px-2.5 text-[11px] font-semibold text-[#39444f] hover:bg-[#eceae3] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3 w-3 ${loadingEntries ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
          </div>

          {entriesError && (
            <p className="rounded-lg border border-[#7d3030]/35 bg-[#fdf3f2] px-2.5 py-2 text-[11px] text-[#6f2916]">
              {entriesError}
            </p>
          )}

          {loadingEntries && entries.length === 0 ? (
            <p className="text-xs text-[#525c66]">Loading feedback…</p>
          ) : entries.length === 0 ? (
            <p className="text-xs text-[#525c66]">No saved feedback entries yet.</p>
          ) : (
            <ul className="divide-y divide-[#eceae3]">
              {entries.map((entry) => {
                const replyHref = buildReplyMailtoHref(entry);
                const categoryLabel =
                  FEEDBACK_CATEGORY_OPTIONS.find((c) => c.value === entry.category)?.label ??
                  entry.category;
                const dateText = entry.createdAt.slice(0, 10);
                return (
                  <li key={entry.id} className="space-y-1.5 py-3 first:pt-1 last:pb-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-[#1a2026]">
                          {entry.subject}
                        </p>
                        <p className="text-[11px] text-[#525c66]">
                          {categoryLabel} · {dateText} · Status:{' '}
                          <strong className="font-semibold text-[#1a2026]">
                            {FEEDBACK_STATUS_LABELS[entry.status]}
                          </strong>
                          {entry.contactEmail ? ` · ${entry.contactEmail}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === entry.id}
                        onClick={() => void handleDeleteEntry(entry.id)}
                        aria-label={`Delete feedback ${entry.subject}`}
                        className="inline-flex min-h-[30px] min-w-[30px] items-center justify-center rounded-md text-[#525c66] hover:bg-[#fdf3f2] hover:text-[#7d3030] disabled:opacity-45"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#39444f]">
                      {entry.message}
                    </p>
                    {(isAdmin || replyHref) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {isAdmin &&
                          (['new', 'reviewed', 'resolved'] as FeedbackStatus[]).map((st) => (
                            <button
                              key={st}
                              type="button"
                              disabled={busyId === entry.id || entry.status === st}
                              onClick={() => void handleStatusChange(entry.id, st)}
                              className={`min-h-[28px] rounded-md border px-2 text-[10.5px] font-semibold transition-colors ${
                                entry.status === st
                                  ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
                                  : 'border-[#d4d1c9] bg-[#fbfaf7] text-[#39444f] hover:bg-[#eceae3]'
                              } disabled:opacity-60`}
                            >
                              {FEEDBACK_STATUS_LABELS[st]}
                            </button>
                          ))}
                        {isAdmin && replyHref && (
                          <a
                            href={replyHref}
                            className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-[#1f4e5f]/35 bg-[#eef4f6] px-2 text-[10.5px] font-semibold text-[#173c4a] hover:bg-[#dfebee]"
                          >
                            <Reply className="h-3 w-3" aria-hidden="true" />
                            Reply by email
                          </a>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
