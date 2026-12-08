import React from 'react';
import { Avatar } from './Avatar';
import { useCareConnect } from '../context/CareConnectContext';
import { getCategoryMeta, getLanguageOption } from '../data/categories';
import { CallLogEntry } from '../types';
import { formatCallDuration, parseCallReportSummary } from '../utils/formatters';

interface CallReportModalProps {
  report: CallLogEntry | null;
  onClose: () => void;
}

export const CallReportModal: React.FC<CallReportModalProps> = ({ report, onClose }) => {
  const { reminders, familyMembers, ringReceiverNow, navigate } = useCareConnect();

  if (!report) return null;

  const linkedReminder = reminders.find((r) => r.id === report.reminderId);
  const member = familyMembers.find(
    (m) => m.id === linkedReminder?.memberId || m.name === report.memberName,
  );
  const catMeta = linkedReminder ? getCategoryMeta(linkedReminder.category) : null;
  const langLabel = getLanguageOption(report.language).label;
  const { headline, transcriptLines } = parseCallReportSummary(report.summary);
  const formattedTime = new Date(report.timestamp).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const isConfirmed = report.outcome === 'completed' && report.confirmedDone;
  const isFollowUp = report.outcome === 'completed' && !report.confirmedDone;

  return (
    <div
      className="fixed inset-0 z-30 bg-light-scrim/50 flex items-end justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-label={`${report.memberName} Call Report`}
    >
      <div className="w-full max-w-[390px] rounded-xl bg-light-surface-container-lowest p-gutter-lg shadow-xl flex flex-col gap-gutter-md">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <Avatar
              src={member?.avatarUrl}
              name={report.memberName}
              className="w-12 h-12 rounded-full"
            />
            <div className="min-w-0">
              <h2 className="font-headline text-headline-md text-light-on-surface truncate">
                {report.memberName}&apos;s Report
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant truncate">
                {report.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report"
            className="w-10 h-10 rounded-full bg-light-surface-container-low text-light-on-surface flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Status & Meta Pills */}
        <div className="flex items-center gap-gutter-xs flex-wrap">
          <span
            className={`inline-flex items-center gap-1 px-gutter-sm py-1 rounded-full font-label text-label-sm ${
              isConfirmed
                ? 'bg-success-container text-on-success-container'
                : isFollowUp
                  ? 'bg-warning-container text-on-warning-container'
                  : 'bg-light-error-container text-light-on-error-container'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              {isConfirmed ? 'check_circle' : isFollowUp ? 'schedule' : 'error'}
            </span>
            <span>
              {isConfirmed
                ? 'Confirmed Done'
                : isFollowUp
                  ? 'Follow-up Needed'
                  : report.outcome === 'declined'
                    ? 'Call Declined'
                    : 'Call Missed'}
            </span>
          </span>

          {catMeta && (
            <span className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                {catMeta.icon}
              </span>
              <span>{catMeta.label}</span>
            </span>
          )}

          <span className="px-gutter-sm py-1 rounded-full bg-light-surface-container-low text-light-on-surface-variant font-label text-label-sm">
            {langLabel}
          </span>
        </div>

        {/* Call Details Grid */}
        <div className="grid grid-cols-2 gap-gutter-sm rounded-lg bg-light-surface-container-low p-gutter-md">
          <div className="flex flex-col">
            <span className="font-label text-label-sm text-light-on-surface-variant">Time</span>
            <span className="font-title text-title-md text-light-on-surface">{formattedTime}</span>
          </div>
          <div className="flex flex-col">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Call Duration
            </span>
            <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
              {formatCallDuration(report.durationSeconds)}
            </span>
          </div>
        </div>

        {/* Spoken Response / Report Summary */}
        <div className="rounded-lg border border-light-primary/30 bg-light-surface p-gutter-md flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-light-primary">
            AI Report
          </span>
          <p className="font-title text-title-md text-light-on-surface">
            {headline ||
              `${report.memberName} ${report.outcome} the call (${formatCallDuration(report.durationSeconds)}).`}
          </p>
        </div>

        {transcriptLines.length > 0 && (
          <div className="rounded-lg border border-light-outline-variant/60 bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs max-h-48 overflow-y-auto">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Voice Conversation
            </span>
            <div className="flex flex-col gap-1.5">
              {transcriptLines.map((line, idx) => (
                <p
                  key={`${idx}-${line.slice(0, 12)}`}
                  className="font-body text-body-md text-light-on-surface"
                >
                  {line}
                </p>
              ))}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="grid grid-cols-2 gap-gutter-sm">
          {linkedReminder ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  void ringReceiverNow(linkedReminder);
                }}
                className="min-h-12 rounded-md bg-light-primary text-light-on-primary font-label text-label-md flex items-center justify-center gap-1 hover:bg-light-primary-container"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  call
                </span>
                <span>Call Again</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate('set-reminder', { reminderId: linkedReminder.id });
                }}
                className="min-h-12 rounded-md bg-light-secondary-container text-light-primary font-label text-label-md flex items-center justify-center gap-1 hover:bg-light-surface-variant"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  update
                </span>
                <span>Reschedule</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="col-span-2 min-h-12 rounded-md bg-light-primary text-light-on-primary font-label text-label-md"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
