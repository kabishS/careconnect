import React from 'react';
import { CareLogo } from '../components/CareLogo';
import { useCareConnect } from '../context/CareConnectContext';
import { getTodayDateStr } from '../data/categories';
import { Reminder } from '../types';
import { getNextUpcomingReminder } from '../utils/formatters';

export const SplashScreen: React.FC = () => {
  const { user, supabaseReady, navigate, reminders, triggerIncomingCall } = useCareConnect();

  const handleSkipToDashboard = () => {
    if (user.id && supabaseReady) {
      navigate('home');
    } else {
      navigate('login');
    }
  };

  const handlePreviewCall = () => {
    const next = getNextUpcomingReminder(reminders) || reminders[0];
    if (next) {
      triggerIncomingCall(next);
      return;
    }
    const previewOnly: Reminder = {
      id: 'preview-demo',
      memberId: '',
      memberName: 'Family Member',
      memberPhone: '',
      title: 'CareConnect Voice Check',
      messageEn: 'Hello! This is a preview of a CareConnect scheduled voice reminder call.',
      messageTa: 'வணக்கம்! இது கேர்-கனெக்ட் குரல் நினைவூட்டல் அழைப்பின் முன்னோட்டம்.',
      category: 'medicine',
      date: getTodayDateStr(),
      time: '09:00',
      repeat: 'once',
      language: 'ta',
      status: 'upcoming',
    };
    triggerIncomingCall(previewOnly);
  };

  return (
    <div className="min-h-screen bg-light-primary text-light-on-primary font-body">
      <main className="min-h-screen w-full max-w-[390px] mx-auto flex flex-col justify-between px-page-margin py-gutter-xl relative overflow-hidden">
        {/* Top subtle trust badge */}
        <header className="flex items-center justify-center pt-gutter-md">
          <div className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-on-primary/15 text-light-on-primary">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              verified_user
            </span>
            <span className="font-label text-label-sm">Family Care &amp; Voice Reminders</span>
          </div>
        </header>

        {/* Center Brand Mark & Tagline */}
        <section className="flex flex-col items-center text-center gap-gutter-lg my-auto">
          <div className="relative flex items-center justify-center w-36 h-36">
            <div
              className="absolute inset-0 rounded-full bg-light-on-primary animate-gentle-pulse"
              aria-hidden="true"
            />
            <div className="relative w-28 h-28 rounded-xl bg-light-surface-container-lowest shadow-lg flex items-center justify-center">
              <CareLogo size={64} />
            </div>
          </div>

          <div className="flex flex-col items-center gap-gutter-sm">
            <h1 className="font-display text-display-lg-mobile text-light-on-primary tracking-tight">
              CareConnect
            </h1>
            <p className="font-headline text-headline-sm text-light-on-primary/90 text-balance">
              Care Beyond Distance
            </p>
          </div>

          <p className="font-body text-body-lg text-light-on-primary/85 max-w-[290px] text-pretty">
            Gentle voice call reminders that keep your loved ones healthy, hydrated, and connected
            every day.
          </p>
        </section>

        {/* Bottom Action Area */}
        <footer className="flex flex-col gap-gutter-md pb-gutter-md">
          <button
            type="button"
            onClick={() => navigate('login')}
            className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[56px] px-gutter-lg rounded-md bg-light-surface-container-lowest text-light-primary shadow-md hover:bg-light-surface-container-low active:scale-[0.98] transition-transform duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-on-primary"
          >
            <span className="font-label text-label-lg">Get Started</span>
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              arrow_forward
            </span>
          </button>

          <div className="flex items-center justify-center gap-gutter-md">
            <button
              type="button"
              onClick={handleSkipToDashboard}
              className="font-label text-label-md text-light-on-primary/90 hover:text-light-on-primary py-gutter-xs px-gutter-sm"
            >
              {user.id ? 'Open Dashboard' : 'Sign In'}
            </button>
            <span className="text-light-on-primary/40" aria-hidden="true">
              •
            </span>
            <button
              type="button"
              onClick={handlePreviewCall}
              className="font-label text-label-md text-light-on-primary/90 hover:text-light-on-primary py-gutter-xs px-gutter-sm"
            >
              Preview Call
            </button>
          </div>
        </footer>
      </main>
    </div>
  );
};
