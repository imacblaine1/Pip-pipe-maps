export const FEEDBACK_RECIPIENT_EMAIL = 'ianmcculloch1994@gmail.com';

export const FEEDBACK_MAX_SUBJECT_LEN = 120;
export const FEEDBACK_MAX_MESSAGE_LEN = 2000;
export const FEEDBACK_MAX_EMAIL_LEN = 160;
export const FEEDBACK_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export type FeedbackCategory = 'bug' | 'suggestion' | 'data_issue' | 'question' | 'other';
export type FeedbackStatus = 'new' | 'reviewed' | 'resolved';

export interface FeedbackEntry {
  id: string;
  ownerId: string;
  category: FeedbackCategory;
  subject: string;
  message: string;
  contactEmail?: string;
  recipientEmail: string;
  status: FeedbackStatus;
  createdAt: string;
  updatedAt: string;
}

export const FEEDBACK_CATEGORY_OPTIONS: Array<{value: FeedbackCategory; label: string}> = [
  {value: 'bug', label: 'Bug / issue'},
  {value: 'suggestion', label: 'Suggestion'},
  {value: 'data_issue', label: 'Map / data issue'},
  {value: 'question', label: 'Question'},
  {value: 'other', label: 'Other'},
];

export const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  new: 'New',
  reviewed: 'Reviewed',
  resolved: 'Resolved',
};

export function createFeedbackId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `fb_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  }
  return `fb_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function isFeedbackAdminEmail(email: string | null | undefined, emailVerified: boolean): boolean {
  return Boolean(emailVerified && email && email.toLowerCase() === FEEDBACK_RECIPIENT_EMAIL);
}

export function buildFeedbackEmailBody(input: {
  category: FeedbackCategory;
  subject: string;
  message: string;
  contactEmail?: string;
  online: boolean;
}): string {
  const categoryLabel =
    FEEDBACK_CATEGORY_OPTIONS.find((c) => c.value === input.category)?.label ?? 'Feedback';
  const lines = [
    `App: pip pipe maps (0.5.0)`,
    `Category: ${categoryLabel}`,
    `Connection: ${input.online ? 'Online' : 'Offline'}`,
  ];
  const reply = (input.contactEmail ?? '').trim();
  if (reply) {
    lines.push(`Reply-to: ${reply}`);
  }
  lines.push('', input.message.trim());
  return lines.join('\n');
}

export function buildFeedbackMailtoHref(input: {
  category: FeedbackCategory;
  subject: string;
  message: string;
  contactEmail?: string;
  online: boolean;
}): string {
  const categoryLabel =
    FEEDBACK_CATEGORY_OPTIONS.find((c) => c.value === input.category)?.label ?? 'Feedback';
  const cleanSubject = (input.subject.trim() || `${categoryLabel} — pip pipe maps`).slice(
    0,
    FEEDBACK_MAX_SUBJECT_LEN,
  );
  const fullSubject = cleanSubject.toLowerCase().includes('pip pipe')
    ? cleanSubject
    : `[pip pipe maps] ${cleanSubject}`;
  const body = buildFeedbackEmailBody(input);
  return `mailto:${FEEDBACK_RECIPIENT_EMAIL}?subject=${encodeURIComponent(fullSubject)}&body=${encodeURIComponent(body)}`;
}

export function buildReplyMailtoHref(entry: FeedbackEntry): string | null {
  const target = (entry.contactEmail ?? '').trim();
  if (!target || !target.includes('@') || /[\s\r\n<>]/.test(target)) {
    return null;
  }
  const subject = `Re: ${entry.subject}`;
  const body = `\n\n--- Original feedback (${entry.category}) ---\n${entry.message}`;
  return `mailto:${encodeURIComponent(target)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
