import React from 'react';
import { useCareConnect } from '../context/CareConnectContext';

interface SupabaseConnectCardProps {
  compact?: boolean;
}

export const SupabaseConnectCard: React.FC<SupabaseConnectCardProps> = () => {
  const { supabaseReady } = useCareConnect();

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
