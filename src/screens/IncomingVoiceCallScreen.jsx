import React, { useEffect } from 'react';
import { Avatar } from '../components/Avatar';
import { useCareConnect } from '../context/CareConnectContext';
import { getCategoryMeta } from '../data/categories';

export const IncomingVoiceCallScreen = () => {
  const {
    user,
    activeCallReminder,
    reminders,
    acceptIncomingCall,
    declineIncomingCall,
  } = useCareConnect();

  useEffect(() => {
    let sentinel = null;
    if (navigator.wakeLock?.request) {
      void navigator.wakeLock
        .request('screen')
        .then((s) => {
          sentinel = s;
        })
        .catch(() => {});
    }
    return () => {
      if (sentinel) {
        void sentinel.release().catch(() => {});
      }
    };
  }, []);

  const reminder = activeCallReminder || reminders[0];
  const category = getCategoryMeta(reminder?.category || 'medicine');
  const callerName = reminder?.callerName || user.name || 'CareConnect';
  const callerAvatar = reminder?.callerAvatarUrl ?? user.avatarUrl;
  const previewText = reminder
    ? reminder.language === 'en'
      ? reminder.messageEn
      : reminder.messageTa || reminder.messageEn
    : 'Scheduled family voice reminder.';

  return (
    <div className="cc-call-shell">
      <main className="cc-call-inner">
        <header className="d-flex flex-column align-items-center gap-1 pt-2">
          <div
            className="d-inline-flex align-items-center gap-2 px-3 py-1 rounded-pill"
            style={{ backgroundColor: 'rgba(255,255,255,0.16)' }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
              call
            </span>
            <span className="small fw-bold">CareConnect Voice Call</span>
          </div>
          <p className="mb-0 opacity-90">Ringing...</p>
        </header>

        <section className="d-flex flex-column align-items-center text-center gap-3 my-auto">
          <div className="position-relative d-flex align-items-center justify-content-center" style={{ width: '176px', height: '176px' }}>
            <div
              className="position-absolute top-0 start-0 w-100 h-100 rounded-circle animate-ring-halo"
              style={{ backgroundColor: 'rgba(255,255,255,0.3)' }}
              aria-hidden="true"
            />
            <div
              className="position-absolute top-0 start-0 w-100 h-100 rounded-circle animate-ring-halo-delayed"
              style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
              aria-hidden="true"
            />
            <Avatar
              src={callerAvatar}
              name={callerName}
              size={128}
              className="position-relative shadow-lg"
              style={{ border: '4px solid #ffffff' }}
            />
          </div>

          <div>
            <h1 className="display-6 fw-bold mb-1">{callerName}</h1>
            <p className="mb-0 opacity-90">
              For {reminder?.memberName || 'Family Member'} • Scheduled {category.label} Reminder
            </p>
          </div>

          <div
            className="w-100 rounded-4 p-3 d-flex flex-column gap-1"
            style={{
              backgroundColor: 'rgba(255,255,255,0.14)',
              border: '1px solid rgba(255,255,255,0.28)',
            }}
          >
            <div className="d-flex align-items-center justify-content-center gap-1 small fw-bold opacity-90">
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                {category.icon}
              </span>
              <span>{reminder?.title || 'Voice Reminder'}</span>
            </div>
            <p className="mb-0 fs-6">&ldquo;{previewText}&rdquo;</p>
          </div>
        </section>

        <footer className="d-flex align-items-center justify-content-around pb-3">
          <div className="d-flex flex-column align-items-center gap-2">
            <button
              type="button"
              onClick={declineIncomingCall}
              aria-label="Decline Call"
              className="cc-call-circle-btn text-white"
              style={{ backgroundColor: 'var(--cc-call-decline)' }}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: '34px', fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                call_end
              </span>
            </button>
            <span className="fw-bold">Decline</span>
          </div>

          <div className="d-flex flex-column align-items-center gap-2">
            <button
              type="button"
              onClick={acceptIncomingCall}
              aria-label="Accept Call"
              className="cc-call-circle-btn text-white"
              style={{ backgroundColor: 'var(--cc-success)' }}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: '34px', fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                call
              </span>
            </button>
            <span className="fw-bold">Accept</span>
          </div>
        </footer>
      </main>
    </div>
  );
};
