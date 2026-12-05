import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { flushOutbox, getPendingOutboxEvents } from '../lib/outbox';
import { useToastStore } from '../stores/useToastStore';

export function useRealtimeSync() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [pendingCount, setPendingCount] = useState(0);
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  useEffect(() => {
    const refreshPending = async () => {
      try {
        const list = await getPendingOutboxEvents();
        setPendingCount(list.length);
      } catch {
        // ignore
      }
    };

    const handleOnline = async () => {
      setIsOnline(true);
      try {
        const synced = await flushOutbox();
        if (synced > 0) {
          pushToast({
            title: `Synced ${synced} offline action${synced > 1 ? 's' : ''}`,
            description: 'All queued check-ins and updates are saved.',
          });
          void qc.invalidateQueries({ queryKey: ['orders'] });
          void qc.invalidateQueries({ queryKey: ['owner-overview'] });
        }
      } catch {
        // retry on next interval
      }
      void refreshPending();
    };

    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    void refreshPending();

    const interval = setInterval(() => {
      void refreshPending();
      if (navigator.onLine) {
        void qc.invalidateQueries({ queryKey: ['orders'] });
        void qc.invalidateQueries({ queryKey: ['owner-overview'] });
      }
    }, 15_000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, [qc, pushToast]);

  return { isOnline, pendingCount };
}
