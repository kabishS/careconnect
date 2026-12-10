import React from 'react';
import { useCareConnect } from '../context/CareConnectContext';

const NAV_ITEMS = [
  { screen: 'home', label: 'Home', icon: 'home' },
  { screen: 'reminders', label: 'Reminders', icon: 'notifications_active' },
  { screen: 'family', label: 'Family', icon: 'group' },
  { screen: 'settings', label: 'Settings', icon: 'settings' },
];

export const BottomNav = ({ current }) => {
  const { navigate } = useCareConnect();

  return (
    <nav aria-label="Main Navigation" className="cc-bottom-nav">
      <div className="row g-1">
        {NAV_ITEMS.map((item) => {
          const isActive = current === item.screen;
          return (
            <div key={item.screen} className="col-3">
              <button
                type="button"
                onClick={() => navigate(item.screen)}
                aria-current={isActive ? 'page' : undefined}
                className="btn w-100 border-0 d-flex flex-column align-items-center justify-content-center gap-1 py-1"
                style={{
                  minHeight: '52px',
                  borderRadius: '12px',
                  color: isActive ? 'var(--cc-primary)' : 'var(--cc-ink-muted)',
                  backgroundColor: isActive ? 'rgba(0, 77, 176, 0.08)' : 'transparent',
                }}
              >
                <span
                  className="material-symbols-outlined"
                  style={{
                    fontSize: '24px',
                    ...(isActive ? { fontVariationSettings: "'FILL' 1" } : {}),
                  }}
                  aria-hidden="true"
                >
                  {item.icon}
                </span>
                <span className="fw-bold" style={{ fontSize: '0.72rem' }}>
                  {item.label}
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </nav>
  );
};
