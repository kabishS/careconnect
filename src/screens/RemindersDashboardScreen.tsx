import React, { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { BottomNav } from '../components/BottomNav';
import { CallReportModal } from '../components/CallReportModal';
import { useCareConnect } from '../context/CareConnectContext';
import { getCategoryMeta, getLanguageOption } from '../data/categories';
import { CallLogEntry, ReminderStatus } from '../types';
import {
  formatCallDuration,
  formatScheduleLabel,
  formatTime12h,
  parseCallReportSummary,
} from '../utils/formatters';

type FilterTab = 'all' | 'upcoming' | 'completed' | 'missed' | 'reports';

export const RemindersDashboardScreen: React.FC = () => {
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

  const [selectedReport, setSelectedReport] = useState<CallLogEntry | null>(null);

  const filtered = reminders.filter((r) => {
    if (filter === 'all') return true;
    if (filter === 'upcoming') return r.status === 'upcoming' || r.status === 'paused';
    return r.status === filter;
  });

  const renderBadge = (status: ReminderStatus) => {
    if (status === 'completed') {
      return (
        <span
          role="status"
          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container shrink-0"
        >
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            check_circle
          </span>
          <span className="font-label text-label-sm">Completed</span>
        </span>
      );
    }
    if (status === 'missed') {
      return (
        <span
          role="status"
          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-error-container text-light-on-error-container shrink-0"
        >
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            error
          </span>
          <span className="font-label text-label-sm">Missed</span>
        </span>
      );
    }
    if (status === 'paused') {
      return (
        <span
          role="status"
          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container text-light-on-surface-variant shrink-0"
        >
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            pause_circle
          </span>
          <span className="font-label text-label-sm">Paused</span>
        </span>
      );
    }
    return (
      <span
        role="status"
        className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container shrink-0"
      >
        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
          schedule
        </span>
        <span className="font-label text-label-sm">Upcoming</span>
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body">
      <div className="min-h-screen w-full max-w-[390px] mx-auto flex flex-col pb-24">
        {/* Header */}
        <header className="px-page-margin pt-gutter-lg pb-gutter-md flex items-center justify-between gap-gutter-sm">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
              Reminders
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Manage scheduled voice calls
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('set-reminder')}
            className="inline-flex items-center justify-center gap-gutter-xs min-h-[48px] px-gutter-md rounded-md bg-light-primary text-light-on-primary shadow-sm hover:bg-light-primary-container"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              add
            </span>
            <span className="font-label text-label-md">New</span>
          </button>
        </header>

        <main className="px-page-margin flex flex-col gap-gutter-md">
          {incomingScheduleNotice && (
            <div
              role="status"
              className="rounded-lg bg-light-secondary-container border border-light-primary/30 text-light-on-secondary-container p-gutter-md flex items-start justify-between gap-gutter-sm shadow-sm"
            >
              <div className="flex items-start gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-light-primary text-[22px] mt-0.5"
                  aria-hidden="true"
                >
                  alarm_on
                </span>
                <p className="font-title text-title-md">{incomingScheduleNotice}</p>
              </div>
              <button
                type="button"
                onClick={clearIncomingScheduleNotice}
                aria-label="Dismiss scheduled call alert"
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          )}

          {callFeedbackNotice && (
            <div
              role="status"
              className="rounded-lg bg-light-secondary-container text-light-on-secondary-container p-gutter-md flex items-start justify-between gap-gutter-sm shadow-sm"
            >
              <p className="font-body text-body-md">{callFeedbackNotice}</p>
              <button
                type="button"
                onClick={clearCallFeedbackNotice}
                aria-label="Dismiss notice"
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          )}

          {/* Filter Tabs */}
          <div
            className="grid grid-cols-5 gap-gutter-xs p-gutter-xs rounded-md bg-light-surface-container-low"
            role="tablist"
            aria-label="Filter Reminders"
          >
            {(['all', 'upcoming', 'completed', 'missed', 'reports'] as FilterTab[]).map((tab) => {
              const active = filter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab)}
                  className={`min-h-11 rounded-DEFAULT font-label text-label-sm capitalize transition-colors ${
                    active
                      ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>

          {/* Reminders List or Call Reports */}
          {filter === 'reports' ? (
            <div className="flex flex-col gap-gutter-sm">
              {callLogs.length === 0 ? (
                <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
                  <span
                    className="material-symbols-outlined text-[36px] text-light-primary"
                    aria-hidden="true"
                  >
                    assignment
                  </span>
                  <p className="font-title text-title-md text-light-on-surface">
                    No call reports yet
                  </p>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    After a family member answers or ends a voice call, their report appears here.
                  </p>
                </div>
              ) : (
                callLogs.map((log) => (
                  <button
                    key={log.id}
                    type="button"
                    onClick={() => setSelectedReport(log)}
                    className="w-full text-left rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-md flex flex-col gap-gutter-xs hover:border-light-primary/50 hover:shadow-md active:scale-[0.99] transition-transform"
                  >
                    <div className="flex items-start justify-between gap-gutter-sm w-full">
                      <div className="min-w-0">
                        <h2 className="font-title text-title-md text-light-on-surface truncate">
                          {log.memberName} • {log.title}
                        </h2>
                        <p className="font-body text-label-sm text-light-on-surface-variant">
                          {getLanguageOption(log.language).shortLabel} • Duration{' '}
                          {formatCallDuration(log.durationSeconds)} •{' '}
                          {new Date(log.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                      <span
                        className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm shrink-0 ${
                          log.outcome === 'completed'
                            ? log.confirmedDone
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-warning-container text-on-warning-container'
                            : 'bg-light-error-container text-light-on-error-container'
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
                    <p className="font-body text-body-md text-light-on-surface">
                      {parseCallReportSummary(log.summary).headline ||
                        `Call ${log.outcome} (${formatCallDuration(log.durationSeconds)})`}
                    </p>
                  </button>
                ))
              )}
            </div>
          ) : (
          <div className="flex flex-col gap-gutter-sm">
            {filtered.length === 0 ? (
              <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-[36px] text-light-primary"
                  aria-hidden="true"
                >
                  notifications_none
                </span>
                <p className="font-title text-title-md text-light-on-surface">
                  No {filter === 'all' ? '' : filter} reminders
                </p>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Tap &ldquo;+ New&rdquo; to schedule a personalized Tamil or English voice call.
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
                  <article
                    key={rem.id}
                    className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-md flex flex-col gap-gutter-sm"
                  >
                    <header className="flex items-start justify-between gap-gutter-sm">
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <Avatar
                          src={isForMe ? rem.callerAvatarUrl : member?.avatarUrl}
                          name={isForMe ? rem.callerName || 'Caregiver' : rem.memberName}
                          className="w-11 h-11 rounded-full"
                        />
                        <div className="min-w-0">
                          <h2 className="font-title text-title-lg text-light-on-surface truncate">
                            {rem.title}
                          </h2>
                          <p className="font-body text-body-md text-light-on-surface-variant truncate">
                            {isForMe
                              ? `${rem.callerName || 'Caregiver'} set call for ${formatTime12h(rem.time)}`
                              : `To ${rem.memberName} • ${formatScheduleLabel(rem)}`}
                          </p>
                        </div>
                      </div>
                      {renderBadge(rem.status)}
                    </header>

                    <p className="font-body text-body-md text-light-on-surface">
                      &ldquo;{displayQuote}&rdquo;
                    </p>

                    <div className="flex items-center justify-between gap-gutter-sm">
                      <div className="flex items-center gap-gutter-sm flex-wrap">
                        <span className="px-gutter-sm py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
                          {cat.label}
                        </span>
                        <span className="px-gutter-sm py-0.5 rounded-full bg-light-surface-container-low text-light-on-surface-variant font-label text-label-sm">
                          {getLanguageOption(rem.language).shortLabel} Voice
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => void ringReceiverNow(rem)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm hover:opacity-90 shrink-0"
                        aria-label={`Ring ${rem.memberName} for ${rem.title}`}
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          call
                        </span>
                        <span>{isForMe ? 'Answer' : 'Ring'}</span>
                      </button>
                    </div>

                    <footer className="grid grid-cols-4 gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant/50">
                      <button
                        type="button"
                        onClick={() => navigate('set-reminder', { reminderId: rem.id })}
                        className="min-h-11 rounded-DEFAULT bg-light-surface-container-low text-light-primary font-label text-label-sm flex items-center justify-center gap-1 hover:bg-light-secondary-container"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          edit
                        </span>
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void togglePauseReminder(rem.id)}
                        className="min-h-11 rounded-DEFAULT bg-light-surface-container-low text-light-on-surface font-label text-label-sm flex items-center justify-center gap-1 hover:bg-light-surface-container"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          {isPaused ? 'play_arrow' : 'pause'}
                        </span>
                        <span>{isPaused ? 'Resume' : 'Pause'}</span>
                      </button>

                      {isMissed ? (
                        <button
                          type="button"
                          onClick={() => {
                            void retryMissedReminder(rem.id);
                            void ringReceiverNow(rem);
                          }}
                          className="min-h-11 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-label-sm flex items-center justify-center gap-1 hover:bg-light-primary-container"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            update
                          </span>
                          <span>Retry</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => navigate('set-reminder', { reminderId: rem.id })}
                          className="min-h-11 rounded-DEFAULT bg-light-surface-container-low text-light-on-surface font-label text-label-sm flex items-center justify-center gap-1 hover:bg-light-surface-container"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            update
                          </span>
                          <span>Move</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void deleteReminder(rem.id)}
                        aria-label={`Delete ${rem.title} reminder`}
                        className="min-h-11 rounded-DEFAULT bg-light-error-container/60 text-light-on-error-container font-label text-label-sm flex items-center justify-center gap-1 hover:bg-light-error-container"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          delete
                        </span>
                        <span>Delete</span>
                      </button>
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
    </div>
  );
};
