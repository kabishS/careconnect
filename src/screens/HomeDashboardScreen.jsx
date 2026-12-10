import React, { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { BottomNav } from '../components/BottomNav';
import { CallReportModal } from '../components/CallReportModal';
import { useCareConnect } from '../context/CareConnectContext';
import { getCategoryMeta, getLanguageOption, getTodayDateStr } from '../data/categories';
import {
  formatCallDuration,
  formatTime12h,
  getGreeting,
  getNextUpcomingReminder,
  parseCallReportSummary,
} from '../utils/formatters';
import { isWebPushSupported } from '../services/pushClient';

export const HomeDashboardScreen = () => {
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
    pushReady,
    enableLockscreenNotifications,
  } = useCareConnect();

  const firstName = (user.name || '').split(/\s+/)[0] || 'Caregiver';
  const [selectedReport, setSelectedReport] = useState(null);
  const [pushDismissed, setPushDismissed] = useState(false);
  const [pushBannerError, setPushBannerError] = useState(null);
  const nextReminder = getNextUpcomingReminder(reminders);
  const nextMember = familyMembers.find((m) => m.id === nextReminder?.memberId);
  const isNextForMe = nextReminder ? isIncomingReminderForMe(nextReminder) : false;

  const today = getTodayDateStr();
  const todaysReminders = reminders.filter(
    (r) => r.date === today || r.repeat === 'daily' || r.repeat === 'weekdays',
  );
  const completedToday = todaysReminders.filter((r) => r.status === 'completed').length;

  return (
    <div className="cc-app-shell cc-app-shell-padded">
      <header className="px-3 pt-4 pb-3 d-flex align-items-center justify-content-between gap-2">
        <div>
          <span className="small fw-bold" style={{ color: 'var(--cc-primary)' }}>
            CareConnect
          </span>
          <h1 className="h3 fw-bold mb-0">
            {getGreeting()}, {firstName}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => navigate('settings')}
          aria-label="Open Profile & Settings"
          className="btn p-0 border-0 position-relative rounded-circle flex-shrink-0"
        >
          <Avatar
            src={user.avatarUrl}
            name={user.name || 'CareConnect'}
            size={48}
            className="shadow-sm"
            style={{ border: '2px solid #fff' }}
          />
          <span
            role="status"
            aria-label="Online"
            className="position-absolute bottom-0 end-0 rounded-circle"
            style={{
              width: '13px',
              height: '13px',
              backgroundColor: 'var(--cc-success)',
              border: '2px solid #fff',
            }}
          />
        </button>
      </header>

      <main className="px-3 d-flex flex-column gap-3">
        {dbError && (
          <div role="alert" className="cc-alert-danger p-3 d-flex align-items-start justify-content-between gap-2">
            <p className="small mb-0">{dbError}</p>
            <button type="button" onClick={clearDbError} aria-label="Dismiss error" className="btn btn-sm p-0 border-0">
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                close
              </span>
            </button>
          </div>
        )}

        {!pushReady && !pushDismissed && isWebPushSupported() && (
          <div role="region" aria-label="Enable Lockscreen Call Alerts" className="cc-alert-info p-3 d-flex align-items-center justify-content-between gap-2 shadow-sm">
            <div className="d-flex align-items-start gap-2 min-w-0">
              <span className="material-symbols-outlined mt-1 flex-shrink-0" style={{ color: 'var(--cc-primary)', fontSize: '22px' }} aria-hidden="true">
                notifications_active
              </span>
              <div className="min-w-0">
                <p className="fw-bold small mb-1">Ring When Phone Is Locked</p>
                <p className="small mb-0 opacity-75">
                  {pushBannerError || 'Allow notifications so CareConnect can alert you when your screen is off.'}
                </p>
              </div>
            </div>
            <div className="d-flex align-items-center gap-1 flex-shrink-0">
              <button
                type="button"
                onClick={() => {
                  void enableLockscreenNotifications().then((res) => {
                    if (!res.ok) setPushBannerError(res.error || 'Could not enable alerts.');
                  });
                }}
                className="btn cc-btn-primary btn-sm px-2"
              >
                Enable
              </button>
              <button
                type="button"
                onClick={() => setPushDismissed(true)}
                aria-label="Dismiss lockscreen notification prompt"
                className="btn btn-sm p-1 border-0"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          </div>
        )}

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

        {latestCallReport && (
          <div
            role="status"
            className={`p-3 shadow-sm d-flex flex-column gap-1 ${
              latestCallReport.outcome === 'completed' && latestCallReport.confirmedDone
                ? 'cc-alert-success'
                : 'cc-alert-warning'
            }`}
          >
            <div className="d-flex align-items-start justify-content-between gap-2">
              <button
                type="button"
                onClick={() => setSelectedReport(latestCallReport)}
                className="btn p-0 border-0 d-flex align-items-center gap-1 text-start flex-grow-1 min-w-0 fw-bold small"
                style={{ color: 'inherit' }}
              >
                <span className="material-symbols-outlined flex-shrink-0" style={{ fontSize: '20px' }} aria-hidden="true">
                  assignment_turned_in
                </span>
                <span className="text-truncate">
                  Call Report: {latestCallReport.memberName} (Tap to view)
                </span>
              </button>
              <button type="button" onClick={clearLatestCallReport} aria-label="Dismiss call report" className="btn btn-sm p-0 border-0">
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setSelectedReport(latestCallReport)}
              className="btn p-0 border-0 text-start small"
              style={{ color: 'inherit' }}
            >
              {parseCallReportSummary(latestCallReport.summary).headline ||
                `${latestCallReport.title} • ${latestCallReport.outcome} (${formatCallDuration(latestCallReport.durationSeconds)})`}
            </button>
          </div>
        )}

        {callFeedbackNotice && (
          <div role="status" className="cc-alert-info p-3 d-flex align-items-start justify-content-between gap-2 shadow-sm">
            <div className="d-flex align-items-start gap-2">
              <span className="material-symbols-outlined mt-1" style={{ fontSize: '20px' }} aria-hidden="true">
                call
              </span>
              <p className="small mb-0">{callFeedbackNotice}</p>
            </div>
            <button type="button" onClick={clearCallFeedbackNotice} aria-label="Dismiss call notice" className="btn btn-sm p-0 border-0">
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                close
              </span>
            </button>
          </div>
        )}

        {missedCallNotice && (
          <div role="alert" className="cc-alert-danger p-3 d-flex align-items-start justify-content-between gap-2 shadow-sm">
            <div className="d-flex align-items-start gap-2">
              <span className="material-symbols-outlined mt-1" style={{ fontSize: '20px' }} aria-hidden="true">
                notification_important
              </span>
              <p className="small mb-0">{missedCallNotice}</p>
            </div>
            <button type="button" onClick={clearMissedCallNotice} aria-label="Dismiss alert" className="btn btn-sm p-0 border-0">
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                close
              </span>
            </button>
          </div>
        )}

        {/* Next Reminder Hero Card */}
        <section aria-label="Upcoming Reminder">
          {nextReminder ? (
            <div className="p-3 text-white shadow rounded-4 d-flex flex-column gap-3" style={{ backgroundColor: 'var(--cc-primary)' }}>
              <div className="d-flex align-items-center justify-content-between gap-2">
                <span className="badge rounded-pill d-inline-flex align-items-center gap-1 px-2 py-1" style={{ backgroundColor: 'rgba(255,255,255,0.18)' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: '16px' }} aria-hidden="true">
                    notifications_active
                  </span>
                  <span>Next Voice Call</span>
                </span>
                <span className="cc-font-mono small fw-bold">{formatTime12h(nextReminder.time)}</span>
              </div>

              <div className="d-flex align-items-center gap-3">
                <Avatar
                  src={isNextForMe ? nextReminder.callerAvatarUrl : nextMember?.avatarUrl}
                  name={isNextForMe ? nextReminder.callerName || 'Caregiver' : nextReminder.memberName}
                  size={56}
                  style={{ border: '2px solid rgba(255,255,255,0.45)' }}
                />
                <div className="min-w-0">
                  <h2 className="h5 fw-bold mb-1 text-white">{nextReminder.title}</h2>
                  <p className="small mb-0 opacity-90">
                    {isNextForMe
                      ? `${nextReminder.callerName || 'Caregiver'} set call for ${formatTime12h(nextReminder.time)}`
                      : `For ${nextReminder.memberName}`}{' '}
                    • {getLanguageOption(nextReminder.language).shortLabel} Voice Call
                  </p>
                </div>
              </div>

              <div className="d-flex align-items-center justify-content-between gap-2 pt-2 border-top border-white border-opacity-25">
                <span className="small opacity-90">
                  {todaysReminders.length} reminders today • {completedToday} completed
                </span>
                <button
                  type="button"
                  onClick={() => void ringReceiverNow(nextReminder)}
                  className="btn bg-white btn-sm rounded-pill fw-bold d-inline-flex align-items-center gap-1 px-3"
                  style={{ color: 'var(--cc-primary)' }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '16px' }} aria-hidden="true">
                    call
                  </span>
                  <span>{isNextForMe ? 'Answer Now' : `Ring ${nextReminder.memberName.split(' ')[0]}`}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="p-3 text-white shadow rounded-4 d-flex flex-column gap-2" style={{ backgroundColor: 'var(--cc-primary)' }}>
              <h2 className="h5 fw-bold mb-0 text-white">
                {dbLoading ? 'Syncing with Supabase...' : 'No upcoming voice calls'}
              </h2>
              <p className="small mb-1 opacity-90">
                {familyMembers.length === 0
                  ? 'Add a family member first, then schedule personalized voice reminders.'
                  : 'Schedule a personalized voice call reminder for medicines, water intake, or daily care.'}
              </p>
              <div>
                {familyMembers.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => navigate('family')}
                    className="btn bg-white btn-sm rounded-pill fw-bold d-inline-flex align-items-center gap-1 px-3"
                    style={{ color: 'var(--cc-primary)' }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '16px' }} aria-hidden="true">
                      person_add
                    </span>
                    <span>Add Family Member</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate('set-reminder')}
                    className="btn bg-white btn-sm rounded-pill fw-bold d-inline-flex align-items-center gap-1 px-3"
                    style={{ color: 'var(--cc-primary)' }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '16px' }} aria-hidden="true">
                      add_alarm
                    </span>
                    <span>Schedule Reminder</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Today's Reminders */}
        <section aria-label="Today's Reminders" className="d-flex flex-column gap-2">
          <div className="d-flex align-items-center justify-content-between">
            <h2 className="h5 fw-bold mb-0">Today&apos;s Reminders</h2>
            <button
              type="button"
              onClick={() => navigate('reminders')}
              className="btn btn-link btn-sm p-0 fw-bold text-decoration-none"
            >
              See All
            </button>
          </div>

          {todaysReminders.length === 0 ? (
            <div className="cc-card p-3 text-center">
              <p className="small text-secondary mb-0">No reminders scheduled for today yet.</p>
            </div>
          ) : (
            <div className="d-flex flex-column gap-2">
              {todaysReminders.slice(0, 4).map((rem) => {
                const cat = getCategoryMeta(rem.category);
                const isCompleted = rem.status === 'completed';
                const isMissed = rem.status === 'missed';
                const isPaused = rem.status === 'paused';

                return (
                  <article key={rem.id} className="cc-card p-3 d-flex align-items-center justify-content-between gap-2">
                    <button
                      type="button"
                      onClick={() => void ringReceiverNow(rem)}
                      className="btn p-0 border-0 d-flex align-items-center gap-2 min-w-0 flex-grow-1 text-start"
                    >
                      <div
                        className={`rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 ${
                          isCompleted
                            ? 'cc-badge-success'
                            : isMissed
                              ? 'cc-badge-danger'
                              : 'cc-badge-info'
                        }`}
                        style={{ width: '40px', height: '40px' }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
                          {cat.icon}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <h3 className="h6 fw-bold mb-0 text-truncate">{rem.title}</h3>
                        <p className="small text-secondary mb-0 text-truncate">
                          {isIncomingReminderForMe(rem)
                            ? `${rem.callerName || 'Caregiver'} set call for ${formatTime12h(rem.time)}`
                            : `To ${rem.memberName} • ${formatTime12h(rem.time)}`}
                        </p>
                      </div>
                    </button>

                    {isCompleted ? (
                      <span role="status" className="badge rounded-pill cc-badge-success d-inline-flex align-items-center gap-1 px-2 py-1 flex-shrink-0">
                        <span className="material-symbols-outlined" style={{ fontSize: '14px' }} aria-hidden="true">
                          check_circle
                        </span>
                        <span>Completed</span>
                      </span>
                    ) : isMissed ? (
                      <span role="status" className="badge rounded-pill cc-badge-danger d-inline-flex align-items-center gap-1 px-2 py-1 flex-shrink-0">
                        <span className="material-symbols-outlined" style={{ fontSize: '14px' }} aria-hidden="true">
                          error
                        </span>
                        <span>Missed</span>
                      </span>
                    ) : (
                      <span role="status" className="badge rounded-pill cc-badge-warning d-inline-flex align-items-center gap-1 px-2 py-1 flex-shrink-0">
                        <span className="material-symbols-outlined" style={{ fontSize: '14px' }} aria-hidden="true">
                          {isPaused ? 'pause_circle' : 'schedule'}
                        </span>
                        <span>{isPaused ? 'Paused' : 'Upcoming'}</span>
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
          <section aria-label="Recent Call Reports" className="d-flex flex-column gap-2">
            <div className="d-flex align-items-center justify-content-between">
              <h2 className="h5 fw-bold mb-0">Recent Call Reports</h2>
              <button
                type="button"
                onClick={() => navigate('reminders', { tab: 'reports' })}
                className="btn btn-link btn-sm p-0 fw-bold text-decoration-none"
              >
                View All
              </button>
            </div>

            <div className="d-flex flex-column gap-2">
              {callLogs.slice(0, 3).map((log) => (
                <button
                  key={log.id}
                  type="button"
                  onClick={() => setSelectedReport(log)}
                  className="btn cc-card p-3 w-100 text-start d-flex flex-column gap-1"
                >
                  <div className="d-flex align-items-center justify-content-between gap-2 w-100">
                    <span className="fw-bold small text-truncate">
                      {log.memberName} • {log.title}
                    </span>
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
                  <p className="small text-secondary mb-0">
                    {parseCallReportSummary(log.summary).headline ||
                      `Call ${log.outcome} • Duration ${formatCallDuration(log.durationSeconds)}`}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      <CallReportModal report={selectedReport} onClose={() => setSelectedReport(null)} />
      <BottomNav current="home" />
    </div>
  );
};
