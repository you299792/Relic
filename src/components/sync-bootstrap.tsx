import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { initSync, resetSync } from '../services/sync';

/** Starts or stops cloud sync as the signed-in user changes. Renders nothing. */
export function SyncBootstrap() {
  const { user, loading } = useAuth();
  const uid = user?.id ?? null;

  useEffect(() => {
    if (loading) return;
    if (uid) void initSync(uid);
    else resetSync();
  }, [uid, loading]);

  return null;
}
