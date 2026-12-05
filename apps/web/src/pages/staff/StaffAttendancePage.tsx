import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDateIST } from '@sudsflow/shared';
import { apiRequest, ApiClientError } from '../../lib/api';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card, Input } from '../../components/carwash/ui';

interface AttendanceHistoryResponse {
  today: string;
  records: Array<{
    id: string;
    workDate: string;
    checkInAt: string | null;
    checkOutAt: string | null;
    status: string;
    isLate: boolean;
    overtimeMinutes: number;
  }>;
  leaves: Array<{
    id: string;
    startDate: string;
    endDate: string;
    reason: string;
    status: string;
  }>;
}

export function StaffAttendancePage() {
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');

  const { data } = useQuery({
    queryKey: ['my-attendance'],
    queryFn: () => apiRequest<AttendanceHistoryResponse>('/api/attendance/me'),
  });

  const todayRecord = data?.records.find((r) => r.workDate === data.today);

  const checkInMutation = useMutation({
    mutationFn: () => apiRequest('/api/attendance/check-in', { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-attendance'] });
      pushToast({ title: 'Checked In!', description: 'Your shift timestamp is recorded.' });
    },
    onError: (err) => {
      pushToast({ title: 'Check-In Error', description: err instanceof ApiClientError ? err.message : '' });
    },
  });

  const checkOutMutation = useMutation({
    mutationFn: () =>
      apiRequest('/api/attendance/check-out', {
        method: 'POST',
        body: JSON.stringify({ breakMinutes: 30 }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-attendance'] });
      pushToast({ title: 'Checked Out!', description: 'Have a great evening.' });
    },
  });

  const leaveMutation = useMutation({
    mutationFn: (payload: { startDate: string; endDate: string; reason: string }) =>
      apiRequest('/api/attendance/leaves', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-attendance'] });
      pushToast({ title: 'Leave request submitted' });
      setStartDate('');
      setEndDate('');
      setReason('');
    },
  });

  const handleLeave = (e: FormEvent) => {
    e.preventDefault();
    leaveMutation.mutate({ startDate, endDate, reason });
  };

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold">My Attendance</h1>
            <p className="text-xs text-[var(--sf-text-muted)]">
              Timestamps are immutable; corrections require Owner approval.
            </p>
          </div>
          <Badge variant={todayRecord?.checkInAt ? 'mint' : 'gold'}>
            {todayRecord?.checkOutAt
              ? 'Shift Complete'
              : todayRecord?.checkInAt
                ? 'On Shift'
                : 'Not Checked In'}
          </Badge>
        </div>

        <div className="flex gap-3">
          {!todayRecord?.checkInAt && (
            <Button
              size="staff"
              className="flex-1"
              loading={checkInMutation.isPending}
              onClick={() => checkInMutation.mutate()}
            >
              Check In Now
            </Button>
          )}
          {todayRecord?.checkInAt && !todayRecord?.checkOutAt && (
            <Button
              size="staff"
              variant="secondary"
              className="flex-1"
              loading={checkOutMutation.isPending}
              onClick={() => checkOutMutation.mutate()}
            >
              Check Out
            </Button>
          )}
        </div>
      </Card>

      <Card>
        <h2 className="font-bold text-sm mb-3">Request Leave</h2>
        <form onSubmit={handleLeave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="From"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
            <Input
              label="To"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              required
            />
          </div>
          <Input
            label="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Personal / Medical..."
            required
          />
          <Button type="submit" size="sm" loading={leaveMutation.isPending}>
            Submit Leave Request
          </Button>
        </form>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-bold text-sm">Recent Attendance</h2>
        <div className="divide-y divide-[var(--sf-border)]">
          {(data?.records ?? []).slice(0, 10).map((r) => (
            <div key={r.id} className="py-2.5 flex items-center justify-between text-xs">
              <span className="font-medium">{formatDateIST(r.workDate)}</span>
              <div className="flex items-center gap-2">
                {r.isLate && <Badge variant="coral">Late</Badge>}
                <Badge variant="mint">{r.status}</Badge>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
