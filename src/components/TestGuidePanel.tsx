import {Check, Copy, RotateCcw} from 'lucide-react';
import {useState} from 'react';
import {BROWSER_TEST_STEPS} from '../lib/testChecklist';
import type {TestResultStatus, TestStepState} from '../lib/types';

interface TestGuidePanelProps {
  results: Record<string, TestStepState>;
  onUpdateResult: (id: string, status: TestResultStatus, note: string) => void;
  onResetResults: () => void;
}

export function TestGuidePanel({results, onUpdateResult, onResetResults}: TestGuidePanelProps) {
  const [copied, setCopied] = useState(false);

  const passCount = BROWSER_TEST_STEPS.filter((s) => results[s.id]?.status === 'pass').length;
  const failCount = BROWSER_TEST_STEPS.filter((s) => results[s.id]?.status === 'fail').length;

  const handleCopyReport = async () => {
    const lines = [
      'pip pipe maps 0.4.2 — browser test report',
      `Summary: ${passCount} pass, ${failCount} fail, ${BROWSER_TEST_STEPS.length - passCount - failCount} untested`,
      `Device UA: ${navigator.userAgent}`,
      `Secure context: ${window.isSecureContext}`,
      '',
      ...BROWSER_TEST_STEPS.map((step, i) => {
        const r = results[step.id] ?? {status: 'untested', note: ''};
        const noteSuffix = r.note.trim() ? ` — Note: ${r.note.trim()}` : '';
        return `${i + 1}. [${r.status.toUpperCase()}] ${step.category}: ${step.title}${noteSuffix}`;
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API can be denied in non-focus contexts; leave silently
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 border-b border-[#e4e1d9] pb-3">
        <p className="text-xs text-[#525c66]">
          <span className="font-mono font-semibold text-[#1a2026] tabular-nums">
            {passCount}/{BROWSER_TEST_STEPS.length}
          </span>{' '}
          passed
          {failCount > 0 && (
            <>
              <span aria-hidden="true"> · </span>
              <span className="font-mono font-semibold text-[#6f2916] tabular-nums">
                {failCount} failed
              </span>
            </>
          )}
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopyReport()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-xs font-semibold text-[#1a2026] transition-colors hover:bg-[#f4f3ef] whitespace-nowrap shrink-0"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#1f4e5f]" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copied ? 'Copied' : 'Copy report'}
          </button>
          <button
            type="button"
            onClick={onResetResults}
            aria-label="Reset test checklist"
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#c8c5bc] bg-white text-[#525c66] transition-colors hover:bg-[#f4f3ef] hover:text-[#1a2026]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-[#525c66]">
        Run these checks on your mobile device to close the acceptance gap from code-only testing. Results
        save locally in this browser.
      </p>

      <ol className="space-y-3">
        {BROWSER_TEST_STEPS.map((step, index) => {
          const state = results[step.id] ?? {status: 'untested', note: ''};
          return (
            <li
              key={step.id}
              className="rounded-xl border border-[#d4d1c9] bg-white p-3.5"
            >
              <p className="text-[11px] font-medium text-[#525c66]">
                <span className="font-mono tabular-nums">{String(index + 1).padStart(2, '0')}</span>
                <span aria-hidden="true"> · </span>
                {step.category}
              </p>
              <h4 className="mt-0.5 text-sm font-semibold text-[#1a2026]">{step.title}</h4>
              <p className="mt-1 text-xs leading-relaxed text-[#39444f]">{step.instruction}</p>
              <p className="mt-1 text-[11px] leading-snug text-[#525c66]">
                Expected: {step.expected}
              </p>

              <div className="mt-2.5 flex items-center gap-1.5" role="group" aria-label={`Status for ${step.title}`}>
                {(['pass', 'fail', 'untested'] as TestResultStatus[]).map((option) => {
                  const active = state.status === option;
                  const label = option === 'pass' ? 'Pass' : option === 'fail' ? 'Fail' : 'Untested';
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => onUpdateResult(step.id, option, state.note)}
                      aria-pressed={active}
                      className={`inline-flex min-h-[36px] flex-1 items-center justify-center rounded-lg border text-xs font-semibold transition-colors ${
                        active && option === 'pass'
                          ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
                          : active && option === 'fail'
                            ? 'border-[#b54224] bg-[#b54224] text-white'
                            : active
                              ? 'border-[#8a9299] bg-[#eceae3] text-[#1a2026]'
                              : 'border-[#d4d1c9] bg-white text-[#525c66] hover:bg-[#f4f3ef]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <input
                type="text"
                value={state.note}
                onChange={(e) => onUpdateResult(step.id, state.status, e.target.value)}
                placeholder="Optional note (observed on device)"
                aria-label={`Note for ${step.title}`}
                className="mt-2 w-full rounded-lg border border-[#d4d1c9] bg-[#faf9f6] px-2.5 py-2 text-xs text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:bg-white focus:outline-none"
              />
            </li>
          );
        })}
      </ol>
    </div>
  );
}
