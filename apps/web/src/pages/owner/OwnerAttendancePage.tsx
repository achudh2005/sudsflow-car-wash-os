import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DEFAULT_FEATURE_FLAGS, formatDateIST, type FeatureFlags } from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card } from '../../components/carwash/ui';

interface BranchAttendanceResponse {
  workDate: string;
  records: Array<{
    attendance: {
      id: string;
      status: string;
      isLate: boolean;
      checkInAt: string | null;
      checkOutAt: string | null;
    };
    employeeName: string;
    employeeCode: string;
    designation: string;
  }>;
  leaves: Array<{
    leave: {
      id: string;
      startDate: string;
      endDate: string;
      reason: string;
      status: string;
    };
    employeeName: string;
  }>;
}

export function OwnerAttendancePage() {
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const { data: featureFlags } = useQuery({
    queryKey: ['feature-flags'],
    queryFn: () => apiRequest<FeatureFlags>('/api/settings/features'),
  });
  const checklistsEnabled = (featureFlags ?? DEFAULT_FEATURE_FLAGS).openingClosingChecklists;

  const { data: checklistToday } = useQuery({
    queryKey: ['checklists-today'],
    queryFn: () =>
      apiRequest<{
        openingDone: boolean;
        closingDone: boolean;
        submissions: Array<{
          id: string;
          shiftType: string;
          ownerStatus: string;
          results: Array<{ itemId: string; label: string; status: string }>;
        }>;
      }>('/api/attendance/checklists/today'),
    enabled: checklistsEnabled,
  });

  const reviewChecklistMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'flagged' }) =>
      apiRequest(`/api/attendance/checklists/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ status, comment: `Marked ${status} by owner` }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['checklists-today'] });
      pushToast({ title: 'Checklist reviewed', variant: 'success' });
    },
  });

  const { data } = useQuery({
    queryKey: ['branch-attendance'],
    queryFn: () => apiRequest<BranchAttendanceResponse>('/api/attendance'),
  });

  const reviewLeave = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      apiRequest(`/api/attendance/leaves/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['branch-attendance'] });
      pushToast({ title: 'Leave request updated' });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Team Attendance & Leaves</h1>
        <p className="text-sm text-[var(--sf-text-muted)]">
          Daily check-ins for {data?.workDate ? formatDateIST(data.workDate) : 'Today'}.
        </p>
      </div>

      <Card className="space-y-3">
        <h2 className="font-bold text-sm">Today&apos;s Check-Ins</h2>
        {!data?.records.length ? (
          <p className="text-xs text-[var(--sf-text-muted)]">No staff checked in yet today.</p>
        ) : (
          <div className="divide-y divide-[var(--sf-border)]">
            {data.records.map((r) => (
              <div key={r.attendance.id} className="py-3 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-sm">{r.employeeName}</div>
                  <div className="text-xs text-[var(--sf-text-muted)]">
                    {r.employeeCode} · {r.designation}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {r.attendance.isLate && <Badge variant="coral">Late</Badge>}
                  <Badge variant="mint">{r.attendance.status}</Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-bold text-sm">Leave Requests</h2>
        {!data?.leaves.length ? (
          <p className="text-xs text-[var(--sf-text-muted)]">No leave requests.</p>
        ) : (
          <div className="space-y-2">
            {data.leaves.map((l) => (
              <div
                key={l.leave.id}
                className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="font-semibold text-sm">{l.employeeName}</div>
                  <div className="text-xs text-[var(--sf-text-muted)]">
                    {l.leave.startDate} → {l.leave.endDate} · {l.leave.reason}
                  </div>
                </div>
                {l.leave.status === 'pending' ? (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => reviewLeave.mutate({ id: l.leave.id, status: 'approved' })}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => reviewLeave.mutate({ id: l.leave.id, status: 'rejected' })}
                    >
                      Reject
                    </Button>
                  </div>
                ) : (
                  <Badge variant={l.leave.status === 'approved' ? 'mint' : 'coral'}>
                    {l.leave.status}
                  </Badge>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {checklistsEnabled && (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-sm">Opening &amp; Closing Checklists</h2>
              <p className="text-xs text-[var(--sf-text-muted)]">
                Today&apos;s shift verification with photo proof
              </p>
            </div>
            <div className="flex gap-2">
              <Badge variant={checklistToday?.openingDone ? 'mint' : 'gold'}>
                Opening: {checklistToday?.openingDone ? 'Done' : 'Pending'}
              </Badge>
              <Badge variant={checklistToday?.closingDone ? 'mint' : 'default'}>
                Closing: {checklistToday?.closingDone ? 'Done' : 'Pending'}
              </Badge>
            </div>
          </div>
          {(checklistToday?.submissions ?? []).length === 0 ? (
            <p className="text-xs text-[var(--sf-text-muted)]">No checklist submissions today.</p>
          ) : (
            <div className="divide-y divide-[var(--sf-border)]">
              {(checklistToday?.submissions ?? []).map((sub) => (
                <div key={sub.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold uppercase">{sub.shiftType}</span> ·{' '}
                    {sub.results.length} item(s) ·{' '}
                    {sub.results.filter((r) => r.status === 'problem').length} problem(s)
                  </div>
                  {sub.ownerStatus === 'pending_review' ? (
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        onClick={() =>
                          reviewChecklistMutation.mutate({ id: sub.id, status: 'approved' })
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          reviewChecklistMutation.mutate({ id: sub.id, status: 'flagged' })
                        }
                      >
                        Flag
                      </Button>
                    </div>
                  ) : (
                    <Badge variant={sub.ownerStatus === 'approved' ? 'mint' : 'coral'}>
                      {sub.ownerStatus}
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
