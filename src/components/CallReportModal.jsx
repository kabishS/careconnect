import React from 'react';
import { Avatar } from './Avatar';
import { useCareConnect } from '../context/CareConnectContext';
import { getCategoryMeta, getLanguageOption } from '../data/categories';
import { formatCallDuration, formatIstTimestamp, parseCallReportSummary } from '../utils/formatters';

export const CallReportModal = ({ report, onClose }) => {
  const { reminders, familyMembers, ringReceiverNow, navigate } = useCareConnect();

  if (!report) return null;

  const linkedReminder = reminders.find((r) => r.id === report.reminderId);
  const member = familyMembers.find(
    (m) => m.id === linkedReminder?.memberId || m.name === report.memberName,
  );
  const catMeta = linkedReminder ? getCategoryMeta(linkedReminder.category) : null;
  const langLabel = getLanguageOption(report.language).label;
  const { headline, transcriptLines } = parseCallReportSummary(report.summary);
  const formattedTime = formatIstTimestamp(report.timestamp, true);

  const isConfirmed = report.outcome === 'completed' && report.confirmedDone;
  const isFollowUp = report.outcome === 'completed' && !report.confirmedDone;

  return (
    <div
      className="cc-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${report.memberName} Call Report`}
    >
      <div className="cc-modal-sheet d-flex flex-column gap-3">
        <div className="d-flex align-items-start justify-content-between gap-2">
          <div className="d-flex align-items-center gap-2 min-w-0">
            <Avatar src={member?.avatarUrl} name={report.memberName} size={48} />
            <div className="min-w-0">
              <h2 className="h5 mb-0 fw-bold text-truncate">{report.memberName}&apos;s Report</h2>
              <p className="small text-secondary mb-0 text-truncate">{report.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report"
            className="btn rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
            style={{ width: '40px', height: '40px', backgroundColor: 'var(--cc-surface-soft)' }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="d-flex align-items-center gap-2 flex-wrap">
          <span
            className={`badge rounded-pill d-inline-flex align-items-center gap-1 px-2 py-1 ${
              isConfirmed
                ? 'cc-badge-success'
                : isFollowUp
                  ? 'cc-badge-warning'
                  : 'cc-badge-danger'
            }`}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '15px' }} aria-hidden="true">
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
            <span className="badge rounded-pill cc-badge-info d-inline-flex align-items-center gap-1 px-2 py-1">
              <span className="material-symbols-outlined" style={{ fontSize: '15px' }} aria-hidden="true">
                {catMeta.icon}
              </span>
              <span>{catMeta.label}</span>
            </span>
          )}

          <span
            className="badge rounded-pill px-2 py-1"
            style={{ backgroundColor: 'var(--cc-surface-soft)', color: 'var(--cc-ink-muted)' }}
          >
            {langLabel}
          </span>
        </div>

        <div className="cc-card-soft p-3 row g-2 m-0">
          <div className="col-6 p-0">
            <div className="small text-secondary fw-semibold">Time</div>
            <div className="fw-bold small">{formattedTime}</div>
          </div>
          <div className="col-6 p-0">
            <div className="small text-secondary fw-semibold">Call Duration</div>
            <div className="cc-font-mono fw-bold small">{formatCallDuration(report.durationSeconds)}</div>
          </div>
        </div>

        <div className="p-3 rounded-4 border" style={{ borderColor: 'rgba(0, 77, 176, 0.3)', backgroundColor: 'var(--cc-surface)' }}>
          <div className="small fw-bold mb-1" style={{ color: 'var(--cc-primary)' }}>
            AI Report
          </div>
          <p className="mb-0 fw-semibold small">
            {headline ||
              `${report.memberName} ${report.outcome} the call (${formatCallDuration(report.durationSeconds)}).`}
          </p>
        </div>

        {transcriptLines.length > 0 && (
          <div className="cc-card-soft p-3 border overflow-auto" style={{ maxHeight: '190px' }}>
            <div className="small text-secondary fw-bold mb-2">Voice Conversation</div>
            <div className="d-flex flex-column gap-1">
              {transcriptLines.map((line, idx) => (
                <p key={`${idx}-${line.slice(0, 12)}`} className="small mb-0">
                  {line}
                </p>
              ))}
            </div>
          </div>
        )}

        <div className="row g-2">
          {linkedReminder ? (
            <>
              <div className="col-6">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    void ringReceiverNow(linkedReminder);
                  }}
                  className="btn cc-btn-primary w-100 d-flex align-items-center justify-content-center gap-1"
                  style={{ minHeight: '48px' }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                    call
                  </span>
                  <span>Call Again</span>
                </button>
              </div>
              <div className="col-6">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate('set-reminder', { reminderId: linkedReminder.id });
                  }}
                  className="btn cc-btn-soft w-100 d-flex align-items-center justify-content-center gap-1"
                  style={{ minHeight: '48px' }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                    update
                  </span>
                  <span>Reschedule</span>
                </button>
              </div>
            </>
          ) : (
            <div className="col-12">
              <button
                type="button"
                onClick={onClose}
                className="btn cc-btn-primary w-100"
                style={{ minHeight: '48px' }}
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
