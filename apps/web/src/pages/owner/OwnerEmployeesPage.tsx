import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatINRFromPaise, rupeesToPaise } from '@sudsflow/shared';
import { apiRequest, ApiClientError } from '../../lib/api';
import { useToastStore } from '../../stores/useToastStore';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
} from '../../components/carwash/ui';
import { SoapSkeleton } from '../../components/carwash/WashLoaders';

interface Employee {
  id: string;
  employeeCode: string;
  fullName: string;
  phone: string;
  email: string | null;
  designation: string;
  roleSlug: 'owner' | 'manager' | 'staff';
  baseSalaryPaise: number;
  workingShift: string;
  joiningDate: string;
  isActive: boolean;
}

export function OwnerEmployeesPage() {
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [designation, setDesignation] = useState('Wash Specialist');
  const [roleSlug, setRoleSlug] = useState<'staff' | 'manager'>('staff');
  const [salaryRupees, setSalaryRupees] = useState('16000');
  const [tempPassword, setTempPassword] = useState('Suds@1234');
  const [formError, setFormError] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['employees', search],
    queryFn: () =>
      apiRequest<Employee[]>(`/api/employees${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  });

  const createMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiRequest('/api/employees', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employees'] });
      pushToast({ title: 'Employee created', description: 'Forced password change enabled on first login.' });
      setCreateOpen(false);
      setFullName('');
      setPhone('');
      setEmail('');
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Could not create employee');
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiRequest(`/api/employees/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employees'] });
      pushToast({ title: 'Employee status updated' });
    },
  });

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    try {
      const baseSalaryPaise = rupeesToPaise(salaryRupees);
      createMutation.mutate({
        fullName,
        phone,
        email,
        designation,
        roleSlug,
        baseSalaryPaise,
        joiningDate: new Date().toISOString().slice(0, 10),
        temporaryPassword: tempPassword,
      });
    } catch {
      setFormError('Enter a valid salary amount');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Employees & Access</h1>
          <p className="text-sm text-[var(--sf-text-muted)]">
            Manage studio staff accounts, roles, shifts, and salaries.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>+ Add Employee</Button>
      </div>

      <Input
        placeholder="Search by name, phone, code, or designation..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {isLoading ? (
        <div className="space-y-3">
          <SoapSkeleton className="h-20 rounded-2xl" />
          <SoapSkeleton className="h-20 rounded-2xl" />
          <SoapSkeleton className="h-20 rounded-2xl" />
        </div>
      ) : isError ? (
        <ErrorState message="Failed to load employees." onRetry={() => refetch()} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          title="No employees found"
          description="Add your first wash specialist or manager to get started."
          action={<Button onClick={() => setCreateOpen(true)}>+ Add Employee</Button>}
        />
      ) : (
        <div className="grid gap-3">
          {data.map((emp) => (
            <Card key={emp.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-base">{emp.fullName}</span>
                  <Badge variant={emp.roleSlug === 'manager' ? 'gold' : 'aqua'}>
                    {emp.roleSlug.toUpperCase()}
                  </Badge>
                  <Badge variant={emp.isActive ? 'mint' : 'coral'}>
                    {emp.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
                <p className="text-xs text-[var(--sf-text-muted)]">
                  {emp.employeeCode} · {emp.designation} · {emp.phone} · Shift: {emp.workingShift}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold tabular-nums">
                  {formatINRFromPaise(emp.baseSalaryPaise)}/mo
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    toggleActiveMutation.mutate({ id: emp.id, isActive: !emp.isActive })
                  }
                >
                  {emp.isActive ? 'Deactivate' : 'Activate'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Register New Employee">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input label="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          <Input
            label="Mobile Number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="9847000010"
            required
          />
          <Input label="Email (optional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Input label="Designation" value={designation} onChange={(e) => setDesignation(e.target.value)} required />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Role</label>
              <select
                value={roleSlug}
                onChange={(e) => setRoleSlug(e.target.value as 'staff' | 'manager')}
                className="w-full min-h-[48px] px-3 rounded-xl bg-[var(--sf-surface-raised)] border border-[var(--sf-border)]"
              >
                <option value="staff">Staff</option>
                <option value="manager">Manager</option>
              </select>
            </div>
            <Input
              label="Base Salary (₹)"
              type="number"
              value={salaryRupees}
              onChange={(e) => setSalaryRupees(e.target.value)}
              required
            />
          </div>
          <Input
            label="Temporary Password"
            value={tempPassword}
            onChange={(e) => setTempPassword(e.target.value)}
            required
          />
          {formError && <p className="text-sm text-[var(--sf-coral)]">{formError}</p>}
          <Button type="submit" loading={createMutation.isPending} className="w-full">
            Create Employee Account
          </Button>
        </form>
      </Modal>
    </div>
  );
}
