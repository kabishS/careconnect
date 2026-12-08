import React from 'react';
import { CareConnectProvider, useCareConnect } from './context/CareConnectContext';
import { SplashScreen } from './screens/SplashScreen';
import { LoginRegistrationScreen } from './screens/LoginRegistrationScreen';
import { HomeDashboardScreen } from './screens/HomeDashboardScreen';
import { SetReminderScreen } from './screens/SetReminderScreen';
import { RemindersDashboardScreen } from './screens/RemindersDashboardScreen';
import { FamilyMembersScreen } from './screens/FamilyMembersScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { IncomingVoiceCallScreen } from './screens/IncomingVoiceCallScreen';
import { ActiveVoiceReminderScreen } from './screens/ActiveVoiceReminderScreen';

const CareConnectRouter: React.FC = () => {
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

export const App: React.FC = () => (
  <CareConnectProvider>
    <CareConnectRouter />
  </CareConnectProvider>
);

export default App;
