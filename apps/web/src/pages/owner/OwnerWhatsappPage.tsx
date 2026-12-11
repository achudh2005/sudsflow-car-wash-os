import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DEFAULT_FEATURE_FLAGS, formatDateIST, type FeatureFlags } from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card, Input, Modal } from '../../components/carwash/ui';

interface WhatsappStatus {
  provider: string;
  isMockMode: boolean;
  configured: boolean;
}

interface WhatsappLog {
  id: string;
  customerId?: string | null;
  recipientPhone: string;
  messageType: string;
  category: string;
  body: string;
  provider: string;
  providerMessageId: string | null;
  status: string;
  createdAt: string;
}

interface QuickReplyAnalytics {
  total: number;
  bookNow: number;
  snoozed: number;
  stopped: number;
}

interface MessageTemplate {
  id: string;
  key: string;
  category: string;
  language: string;
  bodyTemplate: string;
  isEnabled: boolean;
}

export function OwnerWhatsappPage() {
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [editingTpl, setEditingTpl] = useState<MessageTemplate | null>(null);
  const [tplBody, setTplBody] = useState('');
  const [botPhone, setBotPhone] = useState('+919847000001');
  const [botLang, setBotLang] = useState<'en' | 'ml'>('en');
  const [botInput, setBotInput] = useState('hi');
  const [botReply, setBotReply] = useState<string | null>(null);

  const { data: featureFlags } = useQuery({
    queryKey: ['feature-flags'],
    queryFn: () => apiRequest<FeatureFlags>('/api/settings/features'),
  });
  const conciergeEnabled = (featureFlags ?? DEFAULT_FEATURE_FLAGS).conciergeBot;

  const { data: botAnalytics } = useQuery({
    queryKey: ['concierge-analytics'],
    queryFn: () =>
      apiRequest<{
        totalConversations: number;
        resolvedWithoutStaffPct: number;
        botBookingsCount: number;
        avgResponseMs: number;
        handoffQueue: Array<{ sessionId: string; phone: string; language: string }>;
      }>('/api/whatsapp/concierge/analytics'),
    enabled: conciergeEnabled,
  });

  const simBotMutation = useMutation({
    mutationFn: (textOverride?: string) =>
      apiRequest<{ reply: string; paused: boolean; intent: string }>(
        '/api/whatsapp/concierge/simulate',
        {
          method: 'POST',
          body: JSON.stringify({
            phone: botPhone,
            text: textOverride ?? botInput,
            language: botLang,
          }),
        },
      ),
    onSuccess: (res) => {
      setBotReply(res.paused ? '[Bot paused 30m for human handoff]' : res.reply);
      void qc.invalidateQueries({ queryKey: ['concierge-analytics'] });
    },
  });

  const { data: status } = useQuery({
    queryKey: ['whatsapp-status'],
    queryFn: () => apiRequest<WhatsappStatus>('/api/whatsapp/status'),
  });

  const { data: logs } = useQuery({
    queryKey: ['whatsapp-logs'],
    queryFn: () => apiRequest<WhatsappLog[]>('/api/whatsapp/logs'),
  });

  const { data: templates } = useQuery({
    queryKey: ['whatsapp-templates'],
    queryFn: () => apiRequest<MessageTemplate[]>('/api/whatsapp/templates'),
  });

  const { data: qrAnalytics } = useQuery({
    queryKey: ['whatsapp-qr-analytics'],
    queryFn: () => apiRequest<QuickReplyAnalytics>('/api/whatsapp/quick-reply-analytics'),
  });

  const quickReplySimMutation = useMutation({
    mutationFn: async ({
      customerId,
      action,
    }: {
      customerId: string;
      action: 'book_now' | 'remind_next_week' | 'stop_messages';
    }) => {
      const { token } = await apiRequest<{ token: string }>('/api/whatsapp/quick-reply/sign', {
        method: 'POST',
        body: JSON.stringify({ customerId, action }),
      });
      return apiRequest('/api/whatsapp/quick-reply', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
    },
    onSuccess: (_res, vars) => {
      qc.invalidateQueries({ queryKey: ['whatsapp-qr-analytics'] });
      qc.invalidateQueries({ queryKey: ['whatsapp-logs'] });
      pushToast({ title: `Simulated quick-reply: ${vars.action.replace(/_/g, ' ')}` });
    },
  });

  const simMutation = useMutation({
    mutationFn: ({ providerMessageId, nextStatus }: { providerMessageId: string; nextStatus: 'delivered' | 'read' | 'failed' }) =>
      apiRequest('/api/whatsapp/simulate-webhook', {
        method: 'POST',
        body: JSON.stringify({ providerMessageId, status: nextStatus }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['whatsapp-logs'] });
      pushToast({ title: 'Delivery status updated via simulator' });
    },
  });

  const saveTplMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/whatsapp/templates/${editingTpl!.id}`, {
        method: 'PUT',
        body: JSON.stringify({ bodyTemplate: tplBody, isEnabled: editingTpl!.isEnabled }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['whatsapp-templates'] });
      pushToast({ title: 'Template updated' });
      setEditingTpl(null);
    },
  });

  const retryMutation = useMutation({
    mutationFn: (logId: string) =>
      apiRequest(`/api/whatsapp/logs/${logId}/retry`, {
        method: 'POST',
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['whatsapp-logs'] });
      pushToast({ title: 'Failed message re-queued for delivery' });
    },
    onError: (err: Error) => {
      pushToast({ title: 'Retry failed', description: err.message });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Badge variant={status?.isMockMode ? 'gold' : 'mint'}>
            {status?.isMockMode ? 'Test / Simulator Mode' : 'WhatsApp Cloud API Live'}
          </Badge>
          <h1 className="text-2xl font-extrabold tracking-tight mt-1.5">
            WhatsApp Automation & Simulator
          </h1>
          <p className="text-sm text-[var(--sf-text-muted)]">
            Official Cloud API integration, bilingual templates, and real delivery tracking.
          </p>
        </div>
      </div>

      {status?.isMockMode && (
        <Card className="border-amber-500/40 bg-amber-500/5 space-y-1">
          <h2 className="font-bold text-sm">Running in Test / Simulator Mode</h2>
          <p className="text-xs text-[var(--sf-text-muted)]">
            Simulate delivery webhooks and signed Quick-Reply customer taps directly below.
          </p>
        </Card>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card>
          <p className="text-xs text-[var(--sf-text-muted)]">Quick-Reply Taps</p>
          <p className="text-xl font-extrabold tabular-nums">{qrAnalytics?.total ?? 0}</p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--sf-text-muted)]">Book Now</p>
          <p className="text-xl font-extrabold tabular-nums text-[var(--sf-mint)]">
            {qrAnalytics?.bookNow ?? 0}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--sf-text-muted)]">Snoozed (7d)</p>
          <p className="text-xl font-extrabold tabular-nums text-[var(--sf-gold)]">
            {qrAnalytics?.snoozed ?? 0}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--sf-text-muted)]">Opt-outs (STOP)</p>
          <p className="text-xl font-extrabold tabular-nums text-[var(--sf-coral)]">
            {qrAnalytics?.stopped ?? 0}
          </p>
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="font-bold text-sm">Message Delivery Logs</h2>
        {!logs?.length ? (
          <p className="text-xs text-[var(--sf-text-muted)]">
            No WhatsApp messages sent yet. Tap &ldquo;Notify Ready on WhatsApp&rdquo; on any
            Ready-for-Pickup order.
          </p>
        ) : (
          <div className="space-y-2.5">
            {logs.map((l) => (
              <div
                key={l.id}
                className="p-3.5 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)] space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold">{l.recipientPhone}</span>
                    <Badge>{l.category}</Badge>
                    <Badge
                      variant={
                        l.status === 'read' || l.status === 'delivered'
                          ? 'mint'
                          : l.status === 'failed'
                            ? 'coral'
                            : 'aqua'
                      }
                    >
                      {l.status.toUpperCase()}
                    </Badge>
                  </div>
                  <span className="text-[11px] text-[var(--sf-text-muted)]">
                    {formatDateIST(l.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-[var(--sf-text-muted)]">{l.body}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {l.status === 'failed' && (
                    <Button
                      size="sm"
                      variant="gold"
                      loading={retryMutation.isPending}
                      onClick={() => retryMutation.mutate(l.id)}
                    >
                      Retry Failed Send
                    </Button>
                  )}
                  {l.provider === 'mock' && l.providerMessageId && (
                    <>
                      {(['delivered', 'read', 'failed'] as const).map((st) => (
                        <Button
                          key={st}
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            simMutation.mutate({
                              providerMessageId: l.providerMessageId!,
                              nextStatus: st,
                            })
                          }
                        >
                          Simulate {st}
                        </Button>
                      ))}
                      {l.customerId &&
                        (
                          [
                            ['book_now', 'Book now'],
                            ['remind_next_week', 'Remind next week'],
                            ['stop_messages', 'Stop messages'],
                          ] as const
                        ).map(([action, label]) => (
                          <Button
                            key={action}
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              quickReplySimMutation.mutate({
                                customerId: l.customerId!,
                                action,
                              })
                            }
                          >
                            {label}
                          </Button>
                        ))}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-bold text-sm">Bilingual Templates (EN / ML)</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          {(templates ?? []).map((tpl) => (
            <div
              key={tpl.id}
              className="p-3.5 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)] space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold">{tpl.key}</span>
                <Badge variant="aqua">{tpl.language.toUpperCase()}</Badge>
              </div>
              <p className="text-xs text-[var(--sf-text-muted)]">{tpl.bodyTemplate}</p>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setEditingTpl(tpl);
                  setTplBody(tpl.bodyTemplate);
                }}
              >
                Edit Template
              </Button>
            </div>
          ))}
        </div>
      </Card>

      {conciergeEnabled && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-sm">WhatsApp Concierge Bot &amp; Handoff Simulator</h2>
              <p className="text-xs text-[var(--sf-text-muted)]">
                Resolved without staff: {botAnalytics?.resolvedWithoutStaffPct ?? 100}% · Bot
                bookings: {botAnalytics?.botBookingsCount ?? 0} · Handoffs:{' '}
                {botAnalytics?.handoffQueue.length ?? 0}
              </p>
            </div>
            <div className="flex gap-1.5">
              {(['en', 'ml'] as const).map((l) => (
                <Button
                  key={l}
                  size="sm"
                  variant={botLang === l ? 'primary' : 'secondary'}
                  onClick={() => setBotLang(l)}
                >
                  {l.toUpperCase()}
                </Button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Input
              label="Customer Phone"
              value={botPhone}
              onChange={(e) => setBotPhone(e.target.value)}
            />
            <Input
              label="Inbound Message"
              value={botInput}
              onChange={(e) => setBotInput(e.target.value)}
            />
            <div className="flex items-end">
              <Button
                size="sm"
                loading={simBotMutation.isPending}
                onClick={() => simBotMutation.mutate(undefined)}
              >
                Send to Bot
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              ['1', '1: Price list'],
              ['2', '2: Book wash'],
              ['3', '3: Check my car'],
              ['4', '4: Timings'],
              ['5', '5: Human handoff'],
            ].map(([val, label]) => (
              <Button
                key={val}
                size="sm"
                variant="secondary"
                onClick={() => simBotMutation.mutate(val)}
              >
                {label}
              </Button>
            ))}
          </div>
          {botReply && (
            <pre className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)] text-xs whitespace-pre-wrap">
              {botReply}
            </pre>
          )}
        </Card>
      )}

      <Modal
        open={Boolean(editingTpl)}
        onClose={() => setEditingTpl(null)}
        title={`Edit ${editingTpl?.key ?? ''} (${editingTpl?.language.toUpperCase()})`}
      >
        <div className="space-y-4">
          <textarea
            rows={4}
            value={tplBody}
            onChange={(e) => setTplBody(e.target.value)}
            className="w-full p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)] text-sm"
          />
          <Button onClick={() => saveTplMutation.mutate()} loading={saveTplMutation.isPending}>
            Save Template
          </Button>
        </div>
      </Modal>
    </div>
  );
}
