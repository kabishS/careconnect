import React from 'react';
import { useCareConnect } from '../context/CareConnectContext';

interface SupabaseConnectCardProps {
  compact?: boolean;
}

export const SupabaseConnectCard: React.FC<SupabaseConnectCardProps> = ({ compact = false }) => {
  const { supabaseReady } = useCareConnect();

  if (compact && supabaseReady) {
    return (
      <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-md flex items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <span className="material-symbols-outlined text-success text-[22px]" aria-hidden="true">
            cloud_done
          </span>
          <div className="min-w-0">
            <p className="font-title text-title-md text-light-on-surface">Cloud Sync Active</p>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Connected securely via server environment
            </p>
          </div>
        </div>
        <span className="px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm shrink-0">
          Ready
        </span>
      </div>
    );
  }

  if (supabaseReady) return null;

  return (
    <div className="rounded-lg bg-light-error-container text-light-on-error-container p-gutter-md flex items-start gap-gutter-sm">
      <span className="material-symbols-outlined text-[22px] mt-0.5" aria-hidden="true">
        cloud_off
      </span>
      <div className="flex flex-col gap-gutter-xs">
        <h2 className="font-title text-title-md">Backend Not Configured</h2>
        <p className="font-body text-body-md">
          Please configure your server <code className="font-mono text-label-sm">.env</code> file
          and restart the server.
        </p>
      </div>
    </div>
  );
};
