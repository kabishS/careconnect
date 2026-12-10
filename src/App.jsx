import React, { useEffect, useState } from 'react';
import { CareConnectProvider, useCareConnect } from './context/CareConnectContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SplashScreen } from './screens/SplashScreen';
import { LoginRegistrationScreen } from './screens/LoginRegistrationScreen';
import { HomeDashboardScreen } from './screens/HomeDashboardScreen';
import { SetReminderScreen } from './screens/SetReminderScreen';
import { RemindersDashboardScreen } from './screens/RemindersDashboardScreen';
import { FamilyMembersScreen } from './screens/FamilyMembersScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { IncomingVoiceCallScreen } from './screens/IncomingVoiceCallScreen';
import { ActiveVoiceReminderScreen } from './screens/ActiveVoiceReminderScreen';

const OfflineBanner = () => {
  const [offline, setOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  useEffect(() => {
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  if (!offline) return null;
  return (
    <div
      role="status"
      className="cc-alert-warning rounded-0 px-3 py-2 text-center fw-bold small d-flex align-items-center justify-content-center gap-2 sticky-top"
      style={{ zIndex: 50 }}
    >
      <span className="material-symbols-outlined" style={{ fontSize: '16px' }} aria-hidden="true">
        wifi_off
      </span>
      <span>Offline mode — local reminders continue, cloud sync resumes when back online.</span>
    </div>
  );
};

const CareConnectRouter = () => {
  const { screen } = useCareConnect();

  switch (screen) {
    case 'splash':
      return <SplashScreen />;
    case 'login':
      return <LoginRegistrationScreen />;
    case 'home':
      return <HomeDashboardScreen />;
    case 'set-reminder':
      return <SetReminderScreen />;
    case 'reminders':
      return <RemindersDashboardScreen />;
    case 'family':
      return <FamilyMembersScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'incoming-call':
      return <IncomingVoiceCallScreen />;
    case 'active-call':
      return <ActiveVoiceReminderScreen />;
    default:
      return <HomeDashboardScreen />;
  }
};

export const App = () => (
  <ErrorBoundary>
    <OfflineBanner />
    <CareConnectProvider>
      <CareConnectRouter />
    </CareConnectProvider>
  </ErrorBoundary>
);

export default App;
