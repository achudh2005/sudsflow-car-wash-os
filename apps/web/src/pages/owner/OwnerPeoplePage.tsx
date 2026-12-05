import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatINRFromPaise, rupeesToPaise } from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card, Input, Modal } from '../../components/carwash/ui';

interface PerformanceRow {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  designation: string;
  tasksAssigned: number;
  tasksCompleted: number;
  reworkCount: number;
  avgCompletionMinutes: number;
}

interface SalaryTxRow {
  transaction: { id: string; monthYear: string; type: string; amountPaise: number; notes: string | null };
  employeeName: string;
}

export function OwnerPeoplePage() {
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [payOpen, setPayOpen] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [amountRupees, setAmountRupees] = useState('16500');
  const [txType, setTxType] = useState<'salary' | 'advance' | 'commission'>('salary');

  const { data: perf } = useQuery({
    queryKey: ['people-performance'],
    queryFn: () => apiRequest<PerformanceRow[]>('/api/people/performance'),
  });

  const { data: salaryTxs } = useQuery({
    queryKey: ['salary-transactions'],
    queryFn: () => apiRequest<SalaryTxRow[]>('/api/people/salaries/transactions'),
  });

  const payMutation = useMutation({
    mutationFn: (e: FormEvent) => {
      e.preventDefault();
      return apiRequest('/api/people/salaries/transactions', {
        method: 'POST',
        body: JSON.stringify({
          employeeId: selectedEmpId || perf?.[0]?.employeeId,
          monthYear: new Date().toISOString().slice(0, 7),
          type: txType,
          amountPaise: rupeesToPaise(amountRupees),
        }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['salary-transactions'] });
      qc.invalidateQueries({ queryKey: ['financial-summary'] });
      pushToast({ title: 'Salary recorded & posted to expenses' });
      setPayOpen(false);
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Badge variant="aqua">Task-Level Credit · Auto-Expense</Badge>
          <h1 className="text-2xl font-extrabold tracking-tight mt-1.5">
            Employee Performance &amp; Salaries
          </h1>
        </div>
        <Button onClick={() => setPayOpen(true)}>+ Record Salary / Payout</Button>
      </div>

      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[var(--sf-surface)] border-b border-[var(--sf-border)] text-xs uppercase text-[var(--sf-text-muted)]">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Assigned</th>
                <th className="px-4 py-3">Completed</th>
                <th className="px-4 py-3">Rework</th>
                <th className="px-4 py-3">Avg Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sf-border)]">
              {(perf ?? []).map((p) => (
                <tr key={p.employeeId}>
                  <td className="px-4 py-3 font-semibold">{p.fullName}</td>
                  <td className="px-4 py-3 tabular-nums">{p.tasksAssigned}</td>
                  <td className="px-4 py-3 tabular-nums text-[var(--sf-mint)] font-bold">{p.tasksCompleted}</td>
                  <td className="px-4 py-3 tabular-nums text-[var(--sf-coral)]">{p.reworkCount}</td>
                  <td className="px-4 py-3 tabular-nums">{p.avgCompletionMinutes}m</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-bold text-sm">Recent Salary &amp; Commission Payouts</h2>
        <div className="divide-y divide-[var(--sf-border)]">
          {(salaryTxs ?? []).map((s) => (
            <div key={s.transaction.id} className="py-2.5 flex items-center justify-between text-xs">
              <div>
                <span className="font-semibold">{s.employeeName}</span> · {s.transaction.type.toUpperCase()} ({s.transaction.monthYear})
              </div>
              <span className="font-bold tabular-nums">{formatINRFromPaise(s.transaction.amountPaise)}</span>
            </div>
          ))}
        </div>
      </Card>

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Record Salary / Advance">
        <form onSubmit={(e) => payMutation.mutate(e)} className="space-y-4">
          <select
            value={selectedEmpId || perf?.[0]?.employeeId || ''}
            onChange={(e) => setSelectedEmpId(e.target.value)}
            className="w-full min-h-[48px] px-3 rounded-xl bg-[var(--sf-surface-raised)] border border-[var(--sf-border)]"
          >
            {(perf ?? []).map((p) => (
              <option key={p.employeeId} value={p.employeeId}>{p.fullName}</option>
            ))}
          </select>
          <select
            value={txType}
            onChange={(e) => setTxType(e.target.value as 'salary' | 'advance' | 'commission')}
            className="w-full min-h-[48px] px-3 rounded-xl bg-[var(--sf-surface-raised)] border border-[var(--sf-border)]"
          >
            <option value="salary">Monthly Salary</option>
            <option value="advance">Advance</option>
            <option value="commission">Wash Commission</option>
          </select>
          <Input label="Amount (₹)" type="number" value={amountRupees} onChange={(e) => setAmountRupees(e.target.value)} required />
          <Button type="submit" loading={payMutation.isPending} className="w-full">Pay &amp; Post Expense</Button>
        </form>
      </Modal>
    </div>
  );
}
