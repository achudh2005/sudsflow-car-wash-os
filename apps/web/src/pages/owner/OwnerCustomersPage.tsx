import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatINRFromPaise } from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { Badge, Card, Input } from '../../components/carwash/ui';
import { SoapSkeleton } from '../../components/carwash/WashLoaders';

interface CustomerRow {
  id: string;
  customerCode: string;
  fullName: string;
  phone: string;
  segment: string;
  totalVisits: number;
  totalSpentPaise: number;
}

export function OwnerCustomersPage() {
  const [search, setSearch] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['customers', search],
    queryFn: () =>
      apiRequest<CustomerRow[]>(
        `/api/customers${search ? `?search=${encodeURIComponent(search)}` : ''}`,
      ),
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Customer CRM</h1>
        <p className="text-sm text-[var(--sf-text-muted)]">
          Search customers, visit counts, and lifetime spend.
        </p>
      </div>

      <Input
        placeholder="Search by customer name, phone, or code..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {isLoading ? (
        <SoapSkeleton className="h-48 rounded-2xl" />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(data ?? []).map((c) => (
            <Card key={c.id} className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold">{c.fullName}</span>
                <Badge variant={c.segment === 'vip' ? 'gold' : 'aqua'}>
                  {c.segment.toUpperCase()}
                </Badge>
              </div>
              <p className="text-xs text-[var(--sf-text-muted)]">
                {c.customerCode} · {c.phone}
              </p>
              <div className="flex justify-between text-xs pt-1 border-t border-[var(--sf-border)]">
                <span>{c.totalVisits} visits</span>
                <span className="font-bold tabular-nums">
                  {formatINRFromPaise(c.totalSpentPaise)}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
