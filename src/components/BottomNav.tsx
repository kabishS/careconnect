import React from 'react';
import { Screen } from '../types';
import { useCareConnect } from '../context/CareConnectContext';

interface BottomNavProps {
  current: Screen;
}

const NAV_ITEMS: Array<{ screen: Screen; label: string; icon: string }> = [
  { screen: 'home', label: 'Home', icon: 'home' },
  { screen: 'reminders', label: 'Reminders', icon: 'notifications_active' },
  { screen: 'family', label: 'Family', icon: 'group' },
  { screen: 'settings', label: 'Settings', icon: 'settings' },
];

export const BottomNav: React.FC<BottomNavProps> = ({ current }) => {
  const { navigate } = useCareConnect();

  return (
    <nav
      aria-label="Main Navigation"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[390px] bg-light-surface-container-lowest border-t border-light-outline-variant/70 px-gutter-sm py-gutter-xs z-20"
    >
      <div className="grid grid-cols-4 gap-gutter-xs">
        {NAV_ITEMS.map((item) => {
          const isActive = current === item.screen;
          return (
            <button
              key={item.screen}
              type="button"
              onClick={() => navigate(item.screen)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[52px] flex flex-col items-center justify-center gap-gutter-xs rounded-DEFAULT transition-colors duration-state-change ease-state-change ${
                isActive
                  ? 'text-light-primary'
                  : 'text-light-on-surface-variant hover:text-light-primary'
              }`}
            >
              <span
                className="material-symbols-outlined text-[24px]"
                style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                aria-hidden="true"
              >
                {item.icon}
              </span>
              <span className="font-label text-label-sm">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
