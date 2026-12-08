import React from 'react';
import { Avatar } from '../components/Avatar';
import { useCareConnect } from '../context/CareConnectContext';
import { CATEGORY_META } from '../data/categories';

export const IncomingVoiceCallScreen: React.FC = () => {
  const {
    user,
    activeCallReminder,
    reminders,
    acceptIncomingCall,
    declineIncomingCall,
  } = useCareConnect();

  const reminder = activeCallReminder || reminders[0];
  const category = reminder ? CATEGORY_META[reminder.category] : CATEGORY_META.medicine;
  const callerName = reminder?.callerName || user.name || 'CareConnect';
  const callerAvatar = reminder?.callerAvatarUrl ?? user.avatarUrl;
  const previewText = reminder
    ? reminder.language === 'en'
      ? reminder.messageEn
      : reminder.messageTa || reminder.messageEn
    : 'Scheduled family voice reminder.';

  return (
    <div className="min-h-screen bg-light-primary text-light-on-primary font-body">
      <main className="min-h-screen w-full max-w-[390px] mx-auto flex flex-col justify-between px-page-margin py-gutter-xl">
        {/* Top Ringing Status */}
        <header className="flex flex-col items-center gap-gutter-xs pt-gutter-sm">
          <div className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-on-primary/15 text-light-on-primary">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              call
            </span>
            <span className="font-label text-label-sm">CareConnect Voice Call</span>
          </div>
          <p className="font-body text-body-lg text-light-on-primary/90">Ringing...</p>
        </header>

        {/* Caller Identity & Reminder Message Preview */}
        <section className="flex flex-col items-center text-center gap-gutter-lg my-auto">
          <div className="relative flex items-center justify-center w-44 h-44">
            <div
              className="absolute inset-0 rounded-full bg-light-on-primary/30 animate-ring-halo"
              aria-hidden="true"
            />
            <div
              className="absolute inset-0 rounded-full bg-light-on-primary/20 animate-ring-halo-delayed"
              aria-hidden="true"
            />
            <Avatar
              src={callerAvatar}
              name={callerName}
              className="relative w-32 h-32 rounded-full border-4 border-light-on-primary shadow-xl"
            />
          </div>

          <div className="flex flex-col items-center gap-gutter-xs">
            <h1 className="font-display text-display-lg-mobile text-light-on-primary">
              {callerName}
            </h1>
            <p className="font-body text-body-lg text-light-on-primary/85">
              For {reminder?.memberName || 'Family Member'} • Scheduled {category.label} Reminder
            </p>
          </div>

          {/* Reminder Message Preview Card */}
          <div className="w-full rounded-lg bg-light-surface-container-lowest/15 border border-light-on-primary/25 p-gutter-md flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-center gap-gutter-xs text-light-on-primary/90">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {category.icon}
              </span>
              <span className="font-label text-label-sm">
                {reminder?.title || 'Voice Reminder'}
              </span>
            </div>
            <p className="font-body text-body-lg text-light-on-primary text-pretty">
              &ldquo;{previewText}&rdquo;
            </p>
          </div>
        </section>

        {/* Large Elderly-Friendly Accept & Decline Controls */}
        <footer className="flex items-center justify-around gap-gutter-lg pb-gutter-md">
          <div className="flex flex-col items-center gap-gutter-sm">
            <button
              type="button"
              onClick={declineIncomingCall}
              aria-label="Decline Call"
              className="w-20 h-20 rounded-full bg-call-decline text-on-call-decline shadow-xl flex items-center justify-center hover:opacity-95 active:scale-95 transition-transform duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-light-on-primary"
            >
              <span
                className="material-symbols-outlined text-[34px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                call_end
              </span>
            </button>
            <span className="font-label text-label-lg text-light-on-primary">Decline</span>
          </div>

          <div className="flex flex-col items-center gap-gutter-sm">
            <button
              type="button"
              onClick={acceptIncomingCall}
              aria-label="Accept Call"
              className="w-20 h-20 rounded-full bg-success text-on-success shadow-xl flex items-center justify-center hover:opacity-95 active:scale-95 transition-transform duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-light-on-primary"
            >
              <span
                className="material-symbols-outlined text-[34px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                call
              </span>
            </button>
            <span className="font-label text-label-lg text-light-on-primary">Accept</span>
          </div>
        </footer>
      </main>
    </div>
  );
};
