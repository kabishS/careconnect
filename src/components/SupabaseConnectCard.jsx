import React from 'react';
import { useCareConnect } from '../context/CareConnectContext';

export const SupabaseConnectCard = () => {
  const { supabaseReady } = useCareConnect();

  if (supabaseReady) return null;

  return (
    <div className="cc-alert-danger p-3 d-flex align-items-start gap-2">
      <span className="material-symbols-outlined mt-1" style={{ fontSize: '22px' }} aria-hidden="true">
        cloud_off
      </span>
      <div>
        <h2 className="h6 mb-1 fw-bold">Backend Not Configured</h2>
        <p className="small mb-0">
          Please configure your server <code className="cc-font-mono">.env</code> file and restart the server.
        </p>
      </div>
    </div>
  );
};
