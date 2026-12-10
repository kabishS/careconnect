import React from 'react';
import { CareLogo } from '../components/CareLogo';
import { useCareConnect } from '../context/CareConnectContext';
import { getTodayDateStr } from '../data/categories';
import { getNextUpcomingReminder } from '../utils/formatters';

export const SplashScreen = () => {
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
    triggerIncomingCall({
      id: 'preview-demo',
      memberId: '',
      memberName: 'Family Member',
      memberPhone: '',
      title: 'CareConnect Voice Check',
      messageEn: 'Hello! This is a preview of a CareConnect scheduled voice reminder call.',
      messageTa: 'Vanakkam! Idhu CareConnect voice reminder call preview.',
      category: 'medicine',
      date: getTodayDateStr(),
      time: '09:00',
      repeat: 'once',
      language: 'ta',
      status: 'upcoming',
    });
  };

  return (
    <div className="cc-call-shell">
      <main className="cc-call-inner text-center">
        <header className="d-flex justify-content-center pt-2">
          <div
            className="d-inline-flex align-items-center gap-2 px-3 py-1 rounded-pill"
            style={{ backgroundColor: 'rgba(255,255,255,0.16)' }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
              verified_user
            </span>
            <span className="small fw-bold">Family Care &amp; Voice Reminders</span>
          </div>
        </header>

        <section className="d-flex flex-column align-items-center gap-3 my-auto">
          <div className="position-relative d-flex align-items-center justify-content-center" style={{ width: '144px', height: '144px' }}>
            <div
              className="position-absolute top-0 start-0 w-100 h-100 rounded-circle bg-white animate-gentle-pulse"
              aria-hidden="true"
            />
            <div
              className="position-relative bg-white shadow-lg d-flex align-items-center justify-content-center"
              style={{ width: '112px', height: '112px', borderRadius: '28px' }}
            >
              <CareLogo size={64} />
            </div>
          </div>

          <div>
            <h1 className="display-5 fw-bold mb-1">CareConnect</h1>
            <p className="h5 fw-normal opacity-90 mb-0">Care Beyond Distance</p>
          </div>

          <p className="mb-0 opacity-75" style={{ maxWidth: '290px' }}>
            Gentle voice call reminders that keep your loved ones healthy, hydrated, and connected every day.
          </p>
        </section>

        <footer className="d-flex flex-column gap-3 pb-2">
          <button
            type="button"
            onClick={() => navigate('login')}
            className="btn bg-white fw-bold w-100 d-inline-flex align-items-center justify-content-center gap-2 shadow"
            style={{ minHeight: '56px', borderRadius: '14px', color: 'var(--cc-primary)' }}
          >
            <span>Get Started</span>
            <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
              arrow_forward
            </span>
          </button>

          <div className="d-flex align-items-center justify-content-center gap-3">
            <button
              type="button"
              onClick={handleSkipToDashboard}
              className="btn btn-link text-white text-decoration-none fw-bold small p-1"
            >
              {user.id ? 'Open Dashboard' : 'Sign In'}
            </button>
            <span className="opacity-50" aria-hidden="true">
              •
            </span>
            <button
              type="button"
              onClick={handlePreviewCall}
              className="btn btn-link text-white text-decoration-none fw-bold small p-1"
            >
              Preview Call
            </button>
          </div>
        </footer>
      </main>
    </div>
  );
};
