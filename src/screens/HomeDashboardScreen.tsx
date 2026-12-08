import React from 'react';
import { Avatar } from '../components/Avatar';
import { BottomNav } from '../components/BottomNav';
import { useCareConnect } from '../context/CareConnectContext';
import { CATEGORY_META, getLanguageOption, getTodayDateStr } from '../data/categories';
import {
  formatCallDuration,
  formatTime12h,
  getGreeting,
  getNextUpcomingReminder,
} from '../utils/formatters';

export const HomeDashboardScreen: React.FC = () => {
  const {
    user,
    familyMembers,
    reminders,
    callLogs,
    isIncomingReminderForMe,
    dbLoading,
    dbError,
    clearDbError,
    navigate,
    ringReceiverNow,
    missedCallNotice,
    clearMissedCallNotice,
    callFeedbackNotice,
    clearCallFeedbackNotice,
    incomingScheduleNotice,
    clearIncomingScheduleNotice,
    latestCallReport,
    clearLatestCallReport,
  } = useCareConnect();

  const firstName = user.name.split(/\s+/)[0] || 'Caregiver';
  const nextReminder = getNextUpcomingReminder(reminders);
  const nextMember = familyMembers.find((m) => m.id === nextReminder?.memberId);
  const isNextForMe = nextReminder ? isIncomingReminderForMe(nextReminder) : false;

  const today = getTodayDateStr();
  const todaysReminders = reminders.filter(
    (r) => r.date === today || r.repeat === 'daily' || r.repeat === 'weekdays',
  );
  const completedToday = todaysReminders.filter((r) => r.status === 'completed').length;

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body">
      <div className="min-h-screen w-full max-w-[390px] mx-auto flex flex-col pb-24">
        {/* Top Header with Welcome & Avatar */}
        <header className="px-page-margin pt-gutter-lg pb-gutter-md flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-primary">CareConnect</span>
            <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
              {getGreeting()}, {firstName}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => navigate('settings')}
            aria-label="Open Profile & Settings"
            className="relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
          >
            <Avatar
              src={user.avatarUrl}
              name={user.name || 'CareConnect'}
              className="w-12 h-12 rounded-full border-2 border-light-surface-container-lowest shadow-sm"
            />
            <span
              role="status"
              aria-label="Online"
              className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-success ring-2 ring-light-surface-container-lowest"
            />
          </button>
        </header>

        <main className="px-page-margin flex flex-col gap-gutter-lg">
          {dbError && (
            <div
              role="alert"
              className="rounded-lg bg-light-error-container text-light-on-error-container p-gutter-md flex items-start justify-between gap-gutter-sm"
            >
              <p className="font-body text-body-md">{dbError}</p>
              <button
                type="button"
                onClick={clearDbError}
                aria-label="Dismiss error"
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          )}

          {/* Incoming Scheduled Call Notice for Receiver */}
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
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-light-on-secondary-container/10 shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          )}

          {/* Live Call Report Card when Receiver ends call */}
          {latestCallReport && (
            <div
              role="status"
              className="rounded-lg bg-success-container text-on-success-container border border-success/30 p-gutter-md flex flex-col gap-gutter-xs shadow-sm"
            >
              <div className="flex items-start justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-xs">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    assignment_turned_in
                  </span>
                  <span className="font-title text-title-md">
                    Call Report: {latestCallReport.memberName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={clearLatestCallReport}
                  aria-label="Dismiss call report"
                  className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
              <p className="font-body text-body-md">
                {latestCallReport.summary ||
                  `${latestCallReport.title} • ${latestCallReport.outcome} (${formatCallDuration(latestCallReport.durationSeconds)})`}
              </p>
            </div>
          )}

          {/* Live Call Feedback Banner */}
          {callFeedbackNotice && (
            <div
              role="status"
              className="rounded-lg bg-light-secondary-container text-light-on-secondary-container p-gutter-md flex items-start justify-between gap-gutter-sm shadow-sm"
            >
              <div className="flex items-start gap-gutter-sm">
                <span className="material-symbols-outlined text-[20px] mt-0.5" aria-hidden="true">
                  call
                </span>
                <p className="font-body text-body-md">{callFeedbackNotice}</p>
              </div>
              <button
                type="button"
                onClick={clearCallFeedbackNotice}
                aria-label="Dismiss call notice"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-light-on-secondary-container/10 shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          )}

          {/* Missed Call Alert Banner */}
          {missedCallNotice && (
            <div
              role="alert"
              className="rounded-lg bg-light-error-container text-light-on-error-container p-gutter-md flex items-start justify-between gap-gutter-sm shadow-sm"
            >
              <div className="flex items-start gap-gutter-sm">
                <span className="material-symbols-outlined text-[20px] mt-0.5" aria-hidden="true">
                  notification_important
                </span>
                <p className="font-body text-body-md">{missedCallNotice}</p>
              </div>
              <button
                type="button"
                onClick={clearMissedCallNotice}
                aria-label="Dismiss alert"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-light-on-error-container/10 shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          )}

          {/* Upcoming Reminder Highlight Card */}
          <section aria-label="Upcoming Reminder">
            {nextReminder ? (
              <div className="rounded-lg bg-light-primary text-light-on-primary shadow-md p-gutter-md flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-on-primary/15 text-light-on-primary font-label text-label-sm">
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      notifications_active
                    </span>
                    <span>Next Voice Call</span>
                  </span>
                  <span className="font-mono text-mono-md text-light-on-primary tabular-nums">
                    {formatTime12h(nextReminder.time)}
                  </span>
                </div>

                <div className="flex items-center gap-gutter-md">
                  <Avatar
                    src={isNextForMe ? nextReminder.callerAvatarUrl : nextMember?.avatarUrl}
                    name={
                      isNextForMe
                        ? nextReminder.callerName || 'Caregiver'
                        : nextReminder.memberName
                    }
                    className="w-14 h-14 rounded-full border-2 border-light-on-primary/40"
                  />
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <h2 className="font-title text-title-lg text-light-on-primary">
                      {nextReminder.title}
                    </h2>
                    <p className="font-body text-body-md text-light-on-primary/90">
                      {isNextForMe
                        ? `${nextReminder.callerName || 'Caregiver'} set call for ${formatTime12h(nextReminder.time)}`
                        : `For ${nextReminder.memberName}`}{' '}
                      • {getLanguageOption(nextReminder.language).shortLabel} Voice Call
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-on-primary/20">
                  <span className="font-body text-body-md text-light-on-primary/85">
                    {todaysReminders.length} reminders today • {completedToday} completed
                  </span>
                  <button
                    type="button"
                    onClick={() => void ringReceiverNow(nextReminder)}
                    className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-primary font-label text-label-sm hover:bg-light-surface-container-low active:scale-95 transition-transform"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      call
                    </span>
                    <span>
                      {isNextForMe
                        ? 'Answer Now'
                        : `Ring ${nextReminder.memberName.split(' ')[0]}`}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-lg bg-light-primary text-light-on-primary shadow-md p-gutter-md flex flex-col gap-gutter-sm">
                <h2 className="font-title text-title-lg">
                  {dbLoading ? 'Syncing with Supabase...' : 'No upcoming voice calls'}
                </h2>
                <p className="font-body text-body-md text-light-on-primary/85">
                  {familyMembers.length === 0
                    ? 'Add a family member first, then schedule personalized Tamil or English voice reminders.'
                    : 'Schedule a personalized voice call reminder for medicines, water intake, or daily care.'}
                </p>
                <div className="flex items-center gap-gutter-sm pt-gutter-xs">
                  {familyMembers.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => navigate('family')}
                      className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-primary font-label text-label-sm"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        person_add
                      </span>
                      <span>Add Family Member</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate('set-reminder')}
                      className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-primary font-label text-label-sm"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        add_alarm
                      </span>
                      <span>Schedule Reminder</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Three Main Action Cards */}
          <section aria-label="Quick Actions" className="flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Quick Actions</h2>

            <div className="grid grid-cols-1 gap-gutter-sm">
              <button
                type="button"
                onClick={() => navigate('set-reminder')}
                className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-md flex items-center gap-gutter-md text-left hover:border-light-primary/50 hover:shadow-md active:scale-[0.99] transition-transform duration-state-change ease-state-change"
              >
                <div className="w-12 h-12 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
                  <span
                    className="material-symbols-outlined text-[26px]"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                    aria-hidden="true"
                  >
                    favorite
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-title text-title-lg text-light-on-surface">
                    Set Reminder for Loved One
                  </h3>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Schedule a personalized voice call
                  </p>
                </div>
                <span
                  className="material-symbols-outlined text-light-on-surface-variant text-[22px]"
                  aria-hidden="true"
                >
                  chevron_right
                </span>
              </button>

              <button
                type="button"
                onClick={() => navigate('reminders')}
                className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-md flex items-center gap-gutter-md text-left hover:border-light-primary/50 hover:shadow-md active:scale-[0.99] transition-transform duration-state-change ease-state-change"
              >
                <div className="w-12 h-12 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
                    event_note
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-title text-title-lg text-light-on-surface">View Reminders</h3>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Check upcoming, completed &amp; missed
                  </p>
                </div>
                <span
                  className="material-symbols-outlined text-light-on-surface-variant text-[22px]"
                  aria-hidden="true"
                >
                  chevron_right
                </span>
              </button>

              <button
                type="button"
                onClick={() => navigate('settings')}
                className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-md flex items-center gap-gutter-md text-left hover:border-light-primary/50 hover:shadow-md active:scale-[0.99] transition-transform duration-state-change ease-state-change"
              >
                <div className="w-12 h-12 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
                    tune
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-title text-title-lg text-light-on-surface">Settings</h3>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Voice speed, language &amp; alerts
                  </p>
                </div>
                <span
                  className="material-symbols-outlined text-light-on-surface-variant text-[22px]"
                  aria-hidden="true"
                >
                  chevron_right
                </span>
              </button>
            </div>
          </section>

          {/* Today's Reminders List */}
          <section aria-label="Today's Reminders" className="flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Today&apos;s Reminders
              </h2>
              <button
                type="button"
                onClick={() => navigate('reminders')}
                className="font-label text-label-md text-light-primary hover:underline"
              >
                See All
              </button>
            </div>

            {todaysReminders.length === 0 ? (
              <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-md text-center">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  No reminders scheduled for today yet.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-gutter-sm">
                {todaysReminders.slice(0, 4).map((rem) => {
                  const cat = CATEGORY_META[rem.category];
                  const isCompleted = rem.status === 'completed';
                  const isMissed = rem.status === 'missed';
                  const isPaused = rem.status === 'paused';

                  return (
                    <article
                      key={rem.id}
                      className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-md flex items-center justify-between gap-gutter-sm"
                    >
                      <button
                        type="button"
                        onClick={() => void ringReceiverNow(rem)}
                        className="flex items-center gap-gutter-sm min-w-0 flex-1 text-left"
                        title={
                          isIncomingReminderForMe(rem)
                            ? 'Tap to answer voice reminder'
                            : `Tap to ring ${rem.memberName}`
                        }
                      >
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                            isCompleted
                              ? 'bg-success-container text-on-success-container'
                              : isMissed
                                ? 'bg-light-error-container text-light-on-error-container'
                                : 'bg-light-secondary-container text-light-primary'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                            {cat.icon}
                          </span>
                        </div>
                        <div className="flex flex-col min-w-0">
                          <h3 className="font-title text-title-md text-light-on-surface truncate">
                            {rem.title}
                          </h3>
                          <p className="font-body text-body-md text-light-on-surface-variant truncate">
                            {isIncomingReminderForMe(rem)
                              ? `${rem.callerName || 'Caregiver'} set call for ${formatTime12h(rem.time)}`
                              : `To ${rem.memberName} • ${formatTime12h(rem.time)}`}
                          </p>
                        </div>
                      </button>

                      {isCompleted ? (
                        <span
                          role="status"
                          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container shrink-0"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            check_circle
                          </span>
                          <span className="font-label text-label-sm">Completed</span>
                        </span>
                      ) : isMissed ? (
                        <span
                          role="status"
                          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-error-container text-light-on-error-container shrink-0"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            error
                          </span>
                          <span className="font-label text-label-sm">Missed</span>
                        </span>
                      ) : (
                        <span
                          role="status"
                          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container shrink-0"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            {isPaused ? 'pause_circle' : 'schedule'}
                          </span>
                          <span className="font-label text-label-sm">
                            {isPaused ? 'Paused' : 'Upcoming'}
                          </span>
                        </span>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent Call Reports */}
          {callLogs.length > 0 && (
            <section aria-label="Recent Call Reports" className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  Recent Call Reports
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('reminders')}
                  className="font-label text-label-md text-light-primary hover:underline"
                >
                  View All
                </button>
              </div>

              <div className="flex flex-col gap-gutter-sm">
                {callLogs.slice(0, 3).map((log) => (
                  <article
                    key={log.id}
                    className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-md flex flex-col gap-gutter-xs"
                  >
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-title text-title-md text-light-on-surface truncate">
                        {log.memberName} • {log.title}
                      </span>
                      <span
                        className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm shrink-0 ${
                          log.outcome === 'completed'
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-light-error-container text-light-on-error-container'
                        }`}
                      >
                        {log.outcome === 'completed'
                          ? log.confirmedDone
                            ? 'Confirmed ✓'
                            : 'Completed'
                          : log.outcome === 'declined'
                            ? 'Declined'
                            : 'Missed'}
                      </span>
                    </div>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      {log.summary ||
                        `Call ${log.outcome} • Duration ${formatCallDuration(log.durationSeconds)}`}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          )}
        </main>

        <BottomNav current="home" />
      </div>
    </div>
  );
};
