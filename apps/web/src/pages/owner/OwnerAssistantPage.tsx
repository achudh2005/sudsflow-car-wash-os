import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { Badge, Button, Card, Input } from '../../components/carwash/ui';
import { SparkleGleamIcon } from '../../components/carwash/CarWashIcons';

interface ChatMessage {
  role: 'owner' | 'assistant';
  text: string;
  toolUsed?: string;
  period?: string;
}

const SUGGESTIONS = [
  'How much revenue and net profit did I generate?',
  'Which employee washed the most vehicles?',
  'Which package earned the most?',
  'Which customers have not returned in 60 days?',
];

export function OwnerAssistantPage() {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Ask me anything about your studio revenue, net profit, top employees, popular packages, or overdue customers. I query live PostgreSQL records using whitelisted read-only analytics tools.',
    },
  ]);

  const askMutation = useMutation({
    mutationFn: (q: string) =>
      apiRequest<{ answer: string; toolUsed: string; period: string }>('/api/ai/query', {
        method: 'POST',
        body: JSON.stringify({ question: q }),
      }),
    onSuccess: (res) => {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: res.answer, toolUsed: res.toolUsed, period: res.period },
      ]);
    },
  });

  const send = (q: string) => {
    if (!q.trim()) return;
    setMessages((prev) => [...prev, { role: 'owner', text: q }]);
    setQuestion('');
    askMutation.mutate(q);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    send(question);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div>
        <Badge variant="gold">Owner-Only · Read-Only Whitelisted Tools</Badge>
        <h1 className="text-2xl font-extrabold tracking-tight mt-1.5 flex items-center gap-2">
          <SparkleGleamIcon size={22} className="text-[var(--sf-accent)]" />
          AI Business Assistant
        </h1>
      </div>

      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <Button key={s} size="sm" variant="secondary" onClick={() => send(s)}>
            {s}
          </Button>
        ))}
      </div>

      <Card className="space-y-3 min-h-[300px] max-h-[480px] overflow-y-auto">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`p-3.5 rounded-2xl text-sm space-y-1.5 ${
              m.role === 'owner'
                ? 'bg-[var(--sf-accent)] text-[var(--sf-accent-contrast)] ml-10'
                : 'bg-[var(--sf-surface)] border border-[var(--sf-border)] mr-10'
            }`}
          >
            <p>{m.text}</p>
            {m.toolUsed && (
              <div className="text-[11px] opacity-75 font-mono">
                Tool: {m.toolUsed} · Period: {m.period}
              </div>
            )}
          </div>
        ))}
      </Card>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="flex-1">
          <Input
            placeholder="Ask about revenue, profit, staff, or customers..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
        </div>
        <Button type="submit" loading={askMutation.isPending}>
          Ask
        </Button>
      </form>
    </div>
  );
}
