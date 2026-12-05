import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatINRFromPaise, rupeesToPaise } from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card, Input, Modal } from '../../components/carwash/ui';

interface InventoryResponse {
  items: Array<{
    id: string;
    name: string;
    category: string;
    unit: string;
    currentStock: number;
    minStock: number;
    unitCostPaise: number;
  }>;
  lowStockCount: number;
  totalValuationPaise: number;
}

export function OwnerInventoryPage() {
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('litres');
  const [stock, setStock] = useState('10');
  const [minStock, setMinStock] = useState('5');
  const [costRupees, setCostRupees] = useState('450');

  const { data } = useQuery({
    queryKey: ['inventory'],
    queryFn: () => apiRequest<InventoryResponse>('/api/inventory'),
  });

  const createItem = useMutation({
    mutationFn: (e: FormEvent) => {
      e.preventDefault();
      return apiRequest('/api/inventory', {
        method: 'POST',
        body: JSON.stringify({
          name,
          category: 'Chemicals',
          unit,
          currentStock: Number(stock),
          minStock: Number(minStock),
          unitCostPaise: rupeesToPaise(costRupees),
        }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventory'] });
      pushToast({ title: 'Inventory item added' });
      setOpen(false);
      setName('');
    },
  });

  const adjustMutation = useMutation({
    mutationFn: ({ id, delta }: { id: string; delta: number }) =>
      apiRequest(`/api/inventory/${id}/adjust`, {
        method: 'POST',
        body: JSON.stringify({ type: delta > 0 ? 'purchase' : 'usage', quantityDelta: delta }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventory'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex gap-2">
            <Badge variant={data?.lowStockCount ? 'coral' : 'mint'}>
              {data?.lowStockCount ?? 0} Low Stock Alerts
            </Badge>
            <Badge variant="aqua">
              Valuation: {formatINRFromPaise(data?.totalValuationPaise ?? 0)}
            </Badge>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight mt-1.5">Inventory &amp; Stock</h1>
        </div>
        <Button onClick={() => setOpen(true)}>+ Add Item</Button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {(data?.items ?? []).map((item) => {
          const isLow = item.currentStock <= item.minStock;
          return (
            <Card key={item.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold">{item.name}</span>
                <Badge variant={isLow ? 'coral' : 'mint'}>
                  {item.currentStock} {item.unit}
                </Badge>
              </div>
              <p className="text-xs text-[var(--sf-text-muted)]">
                Min threshold: {item.minStock} {item.unit} · {formatINRFromPaise(item.unitCostPaise)}/{item.unit}
              </p>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => adjustMutation.mutate({ id: item.id, delta: -1 })}>
                  −1 Used
                </Button>
                <Button size="sm" onClick={() => adjustMutation.mutate({ id: item.id, delta: 5 })}>
                  +5 Restock
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Inventory Item">
        <form onSubmit={(e) => createItem.mutate(e)} className="space-y-4">
          <Input label="Item Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Snow Foam Shampoo" required />
          <div className="grid grid-cols-3 gap-3">
            <Input label="Unit" value={unit} onChange={(e) => setUnit(e.target.value)} required />
            <Input label="Stock" type="number" value={stock} onChange={(e) => setStock(e.target.value)} required />
            <Input label="Min Alert" type="number" value={minStock} onChange={(e) => setMinStock(e.target.value)} required />
          </div>
          <Input label="Unit Cost (₹)" type="number" value={costRupees} onChange={(e) => setCostRupees(e.target.value)} required />
          <Button type="submit" loading={createItem.isPending} className="w-full">Save Item</Button>
        </form>
      </Modal>
    </div>
  );
}
