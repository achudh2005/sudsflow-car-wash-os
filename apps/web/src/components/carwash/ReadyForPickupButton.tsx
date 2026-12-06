import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiRequest, ApiClientError } from '../../lib/api';
import { useToastStore } from '../../stores/useToastStore';
import { Button } from './ui';
import { SparkleGleamIcon } from './CarWashIcons';

export function ReadyForPickupButton({
  orderId,
  plateFormatted,
  undoDelaySeconds = 8,
}: {
  orderId: string;
  plateFormatted: string;
  undoDelaySeconds?: number;
}) {
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [failed, setFailed] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  const triggerSend = async () => {
    setSending(true);
    setFailed(false);
    try {
      if (navigator.vibrate) navigator.vibrate(40);
      await apiRequest(`/api/whatsapp/ready/${orderId}`, {
        method: 'POST',
        headers: { 'Idempotency-Key': `ready_${orderId}` },
        body: JSON.stringify({}),
      });
      setSent(true);
      await qc.invalidateQueries({ queryKey: ['whatsapp-logs'] });
      pushToast({
        title: `WhatsApp sent for ${plateFormatted}`,
        description: 'Accepted by messaging provider.',
      });
    } catch (err) {
      setFailed(true);
      pushToast({
        title: 'Notification failed',
        description: err instanceof ApiClientError ? err.message : 'Tap Retry or Call customer.',
      });
    } finally {
      setSending(false);
    }
  };

  const handleClick = () => {
    if (undoDelaySeconds <= 0) {
      void triggerSend();
      return;
    }
    setCountdown(undoDelaySeconds);
    timerRef.current = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          if (timerRef.current) window.clearInterval(timerRef.current);
          void triggerSend();
          return null;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const cancelCountdown = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    setCountdown(null);
    pushToast({ title: 'Ready notification cancelled' });
  };

  if (sent) {
    return (
      <Button size="staff" variant="secondary" disabled className="flex-1">
        ✓ Customer Notified
      </Button>
    );
  }

  if (countdown !== null) {
    return (
      <Button size="staff" variant="gold" onClick={cancelCountdown} className="flex-1">
        Sending in {countdown}s — Tap to Undo
      </Button>
    );
  }

  return (
    <Button
      size="staff"
      variant={failed ? 'danger' : 'primary'}
      loading={sending}
      onClick={handleClick}
      className="flex-1"
      data-testid="ready-for-pickup-btn"
    >
      <SparkleGleamIcon size={20} />
      {failed ? 'Retry WhatsApp Ready' : 'Notify Ready on WhatsApp'}
    </Button>
  );
}
