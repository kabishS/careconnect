import React, { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { BottomNav } from '../components/BottomNav';
import { CallReportModal } from '../components/CallReportModal';
import { useCareConnect } from '../context/CareConnectContext';
import { getCategoryMeta, getLanguageOption } from '../data/categories';
import {
  formatCallDuration,
  formatIstTimestamp,
  formatScheduleLabel,
  formatTime12h,
  parseCallReportSummary,
} from '../utils/formatters';

export const RemindersDashboardScreen = () => {
  const {
    reminders,
    callLogs,
    remindersTab: filter,
    setRemindersTab: setFilter,
    familyMembers,
    isIncomingReminderForMe,
    navigate,
    togglePauseReminder,
    deleteReminder,
    retryMissedReminder,
    ringReceiverNow,
    callFeedbackNotice,
    clearCallFeedbackNotice,
    incomingScheduleNotice,
    clearIncomingScheduleNotice,
  } = useCareConnect();

  const [selectedReport, setSelectedReport] = useState(null);

  const filtered = reminders.filter((r) => {
    if (filter === 'all') return true;
    if (filter === 'upcoming') return r.status === 'upcoming' || r.status === 'paused';
    return r.status === filter;
  });

  const renderBadge = (status) => {
    if (status === 'completed') {
      return (
        <span role="status" className="badge rounded-pill cc-badge-success d-inline-flex align-items-center gap-1 px-2 py-1 flex-shrink-0">
          <span className="material-symbols-outlined" style={{ fontSize: '14px' }} aria-hidden="true">
            check_circle
          </span>
          <span>Completed</span>
        </span>
      );
    }
    if (status === 'missed') {
      return (
        <span role="status" className="badge rounded-pill cc-badge-danger d-inline-flex align-items-center gap-1 px-2 py-1 flex-shrink-0">
          <span className="material-symbols-outlined" style={{ fontSize: '14px' }} aria-hidden="true">
            error
          </span>
          <span>Missed</span>
        </span>
      );
    }
    if (status === 'paused') {
      return (
        <span role="status" className="badge rounded-pill text-secondary bg-light border d-inline-flex align-items-center gap-1 px-2 py-1 flex-shrink-0">
          <span className="material-symbols-outlined" style={{ fontSize: '14px' }} aria-hidden="true">
            pause_circle
          </span>
          <span>Paused</span>
        </span>
      );
    }
    return (
      <span role="status" className="badge rounded-pill cc-badge-warning d-inline-flex align-items-center gap-1 px-2 py-1 flex-shrink-0">
        <span className="material-symbols-outlined" style={{ fontSize: '14px' }} aria-hidden="true">
          schedule
        </span>
        <span>Upcoming</span>
      </span>
    );
  };

  return (
    <div className="cc-app-shell cc-app-shell-padded">
      <header className="px-3 pt-4 pb-3 d-flex align-items-center justify-content-between gap-2">
        <div>
          <h1 className="h3 fw-bold mb-0">Reminders</h1>
          <p className="small text-secondary mb-0">Manage scheduled voice calls</p>
        </div>
        <button
          type="button"
          onClick={() => navigate('set-reminder')}
          className="btn cc-btn-primary d-inline-flex align-items-center gap-1 px-3"
          style={{ minHeight: '46px' }}
        >
          <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
            add
          </span>
          <span>New</span>
        </button>
      </header>

      <main className="px-3 d-flex flex-column gap-3">
        {incomingScheduleNotice && (
          <div role="status" className="cc-alert-info p-3 d-flex align-items-start justify-content-between gap-2 shadow-sm">
            <div className="d-flex align-items-start gap-2">
              <span className="material-symbols-outlined mt-1" style={{ color: 'var(--cc-primary)', fontSize: '22px' }} aria-hidden="true">
                alarm_on
              </span>
              <p className="small fw-bold mb-0">{incomingScheduleNotice}</p>
            </div>
            <button type="button" onClick={clearIncomingScheduleNotice} aria-label="Dismiss scheduled call alert" className="btn btn-sm p-0 border-0">
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                close
              </span>
            </button>
          </div>
        )}

        {callFeedbackNotice && (
          <div role="status" className="cc-alert-info p-3 d-flex align-items-start justify-content-between gap-2 shadow-sm">
            <p className="small mb-0">{callFeedbackNotice}</p>
            <button type="button" onClick={clearCallFeedbackNotice} aria-label="Dismiss notice" className="btn btn-sm p-0 border-0">
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                close
              </span>
            </button>
          </div>
        )}

        <div className="cc-tab-bar d-flex gap-1" role="tablist" aria-label="Filter Reminders">
          {['all', 'upcoming', 'completed', 'missed', 'reports'].map((tab) => {
            const active = filter === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab)}
                className={`cc-tab-btn flex-fill text-capitalize px-1 ${active ? 'active' : ''}`}
              >
                {tab}
              </button>
            );
          })}
        </div>

        {filter === 'reports' ? (
          <div className="d-flex flex-column gap-2">
            {callLogs.length === 0 ? (
              <div className="cc-card p-4 text-center d-flex flex-column align-items-center gap-2">
                <span className="material-symbols-outlined" style={{ fontSize: '36px', color: 'var(--cc-primary)' }} aria-hidden="true">
                  assignment
                </span>
                <p className="fw-bold mb-0">No call reports yet</p>
                <p className="small text-secondary mb-0">
                  After a family member answers or ends a voice call, their report appears here.
                </p>
              </div>
            ) : (
              callLogs.map((log) => (
                <button
                  key={log.id}
                  type="button"
                  onClick={() => setSelectedReport(log)}
                  className="btn cc-card p-3 w-100 text-start d-flex flex-column gap-1"
                >
                  <div className="d-flex align-items-start justify-content-between gap-2 w-100">
                    <div className="min-w-0">
                      <h2 className="h6 fw-bold mb-0 text-truncate">
                        {log.memberName} • {log.title}
                      </h2>
                      <p className="small text-secondary mb-0">
                        {getLanguageOption(log.language).shortLabel} • Duration {formatCallDuration(log.durationSeconds)} •{' '}
                        {formatIstTimestamp(log.timestamp)}
                      </p>
                    </div>
                    <span
                      className={`badge rounded-pill px-2 py-1 flex-shrink-0 ${
                        log.outcome === 'completed'
                          ? log.confirmedDone
                            ? 'cc-badge-success'
                            : 'cc-badge-warning'
                          : 'cc-badge-danger'
                      }`}
                    >
                      {log.outcome === 'completed'
                        ? log.confirmedDone
                          ? 'Confirmed ✓'
                          : 'Follow-up Needed'
                        : log.outcome === 'declined'
                          ? 'Declined'
                          : 'Missed'}
                    </span>
                  </div>
                  <p className="small mb-0">
                    {parseCallReportSummary(log.summary).headline ||
                      `Call ${log.outcome} (${formatCallDuration(log.durationSeconds)})`}
                  </p>
                </button>
              ))
            )}
          </div>
        ) : (
          <div className="d-flex flex-column gap-2">
            {filtered.length === 0 ? (
              <div className="cc-card p-4 text-center d-flex flex-column align-items-center gap-2">
                <span className="material-symbols-outlined" style={{ fontSize: '36px', color: 'var(--cc-primary)' }} aria-hidden="true">
                  notifications_none
                </span>
                <p className="fw-bold mb-0">No {filter === 'all' ? '' : filter} reminders</p>
                <p className="small text-secondary mb-0">
                  Tap &ldquo;+ New&rdquo; to schedule a personalized voice call.
                </p>
              </div>
            ) : (
              filtered.map((rem) => {
                const member = familyMembers.find((m) => m.id === rem.memberId);
                const cat = getCategoryMeta(rem.category);
                const isPaused = rem.status === 'paused';
                const isMissed = rem.status === 'missed';
                const isForMe = isIncomingReminderForMe(rem);
                const displayQuote = rem.language === 'en' ? rem.messageEn : rem.messageTa || rem.messageEn;

                return (
                  <article key={rem.id} className="cc-card p-3 d-flex flex-column gap-2">
                    <header className="d-flex align-items-start justify-content-between gap-2">
                      <div className="d-flex align-items-center gap-2 min-w-0">
                        <Avatar
                          src={isForMe ? rem.callerAvatarUrl : member?.avatarUrl}
                          name={isForMe ? rem.callerName || 'Caregiver' : rem.memberName}
                          size={44}
                        />
                        <div className="min-w-0">
                          <h2 className="h6 fw-bold mb-0 text-truncate">{rem.title}</h2>
                          <p className="small text-secondary mb-0 text-truncate">
                            {isForMe
                              ? `${rem.callerName || 'Caregiver'} set call for ${formatTime12h(rem.time)}`
                              : `To ${rem.memberName} • ${formatScheduleLabel(rem)}`}
                          </p>
                        </div>
                      </div>
                      {renderBadge(rem.status)}
                    </header>

                    <p className="small mb-0">&ldquo;{displayQuote}&rdquo;</p>

                    <div className="d-flex align-items-center justify-content-between gap-2">
                      <div className="d-flex align-items-center gap-1 flex-wrap">
                        <span className="badge rounded-pill cc-badge-info">{cat.label}</span>
                        <span className="badge rounded-pill bg-light text-secondary border">
                          {getLanguageOption(rem.language).shortLabel} Voice
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => void ringReceiverNow(rem)}
                        className="btn btn-sm rounded-pill cc-badge-success border-0 fw-bold d-inline-flex align-items-center gap-1 px-2 flex-shrink-0"
                        aria-label={`Ring ${rem.memberName} for ${rem.title}`}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '15px' }} aria-hidden="true">
                          call
                        </span>
                        <span>{isForMe ? 'Answer' : 'Ring'}</span>
                      </button>
                    </div>

                    <footer className="row g-1 pt-2 border-top">
                      <div className="col-3">
                        <button
                          type="button"
                          onClick={() => navigate('set-reminder', { reminderId: rem.id })}
                          className="btn btn-light btn-sm w-100 fw-bold d-flex align-items-center justify-content-center gap-1"
                          style={{ minHeight: '42px', color: 'var(--cc-primary)' }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: '15px' }} aria-hidden="true">
                            edit
                          </span>
                          <span>Edit</span>
                        </button>
                      </div>
                      <div className="col-3">
                        <button
                          type="button"
                          onClick={() => void togglePauseReminder(rem.id)}
                          className="btn btn-light btn-sm w-100 fw-bold d-flex align-items-center justify-content-center gap-1"
                          style={{ minHeight: '42px' }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: '15px' }} aria-hidden="true">
                            {isPaused ? 'play_arrow' : 'pause'}
                          </span>
                          <span>{isPaused ? 'Play' : 'Pause'}</span>
                        </button>
                      </div>
                      <div className="col-3">
                        {isMissed ? (
                          <button
                            type="button"
                            onClick={() => {
                              void retryMissedReminder(rem.id);
                              void ringReceiverNow(rem);
                            }}
                            className="btn cc-btn-primary btn-sm w-100 d-flex align-items-center justify-content-center gap-1"
                            style={{ minHeight: '42px' }}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '15px' }} aria-hidden="true">
                              update
                            </span>
                            <span>Retry</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => navigate('set-reminder', { reminderId: rem.id })}
                            className="btn btn-light btn-sm w-100 fw-bold d-flex align-items-center justify-content-center gap-1"
                            style={{ minHeight: '42px' }}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '15px' }} aria-hidden="true">
                              update
                            </span>
                            <span>Move</span>
                          </button>
                        )}
                      </div>
                      <div className="col-3">
                        <button
                          type="button"
                          onClick={() => void deleteReminder(rem.id)}
                          aria-label={`Delete ${rem.title} reminder`}
                          className="btn btn-sm w-100 fw-bold d-flex align-items-center justify-content-center gap-1 cc-badge-danger border-0"
                          style={{ minHeight: '42px' }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: '15px' }} aria-hidden="true">
                            delete
                          </span>
                          <span>Del</span>
                        </button>
                      </div>
                    </footer>
                  </article>
                );
              })
            )}
          </div>
        )}
      </main>

      <CallReportModal report={selectedReport} onClose={() => setSelectedReport(null)} />
      <BottomNav current="reminders" />
    </div>
  );
};
