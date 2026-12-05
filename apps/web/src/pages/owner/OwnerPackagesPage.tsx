import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatINRFromPaise, rupeesToPaise } from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card, Input, Modal } from '../../components/carwash/ui';

interface PackageItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  estimatedMinutes: number;
  basePricePaise: number;
  version: number;
  isActive: boolean;
}

export function OwnerPackagesPage() {
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [priceRupees, setPriceRupees] = useState('499');
  const [minutes, setMinutes] = useState('45');

  const { data } = useQuery({
    queryKey: ['packages'],
    queryFn: () => apiRequest<{ packages: PackageItem[] }>('/api/packages'),
  });

  const createMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiRequest('/api/packages', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['packages'] });
      qc.invalidateQueries({ queryKey: ['public-studio'] });
      pushToast({ title: 'Service package created' });
      setOpen(false);
    },
  });

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    createMutation.mutate({
      name,
      slug: slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      description,
      estimatedMinutes: Number(minutes),
      basePricePaise: rupeesToPaise(priceRupees),
      includedServices: ['Snow Foam Wash', 'Microfibre Dry'],
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Services & Packages</h1>
          <p className="text-sm text-[var(--sf-text-muted)]">
            Versioned pricing — old invoices never change when prices update.
          </p>
        </div>
        <Button onClick={() => setOpen(true)}>+ New Package</Button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {(data?.packages ?? []).map((pkg) => (
          <Card key={pkg.id} className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="font-bold">{pkg.name}</h2>
              <Badge variant="aqua">v{pkg.version}</Badge>
            </div>
            <p className="text-xs text-[var(--sf-text-muted)]">{pkg.description}</p>
            <div className="pt-2 flex items-center justify-between">
              <span className="text-lg font-extrabold tabular-nums">
                {formatINRFromPaise(pkg.basePricePaise)}
              </span>
              <span className="text-xs text-[var(--sf-text-muted)]">~{pkg.estimatedMinutes}m</span>
            </div>
          </Card>
        ))}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Create Wash Package">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input label="Package Name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label="Slug" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="monsoon-underbody" />
          <Input label="Description" value={description} onChange={(e) => setDescription(e.target.value)} required />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Base Price (₹)" type="number" value={priceRupees} onChange={(e) => setPriceRupees(e.target.value)} required />
            <Input label="Est. Minutes" type="number" value={minutes} onChange={(e) => setMinutes(e.target.value)} required />
          </div>
          <Button type="submit" loading={createMutation.isPending} className="w-full">
            Save Package
          </Button>
        </form>
      </Modal>
    </div>
  );
}
