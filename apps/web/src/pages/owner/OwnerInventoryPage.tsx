import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_FEATURE_FLAGS,
  formatINRFromPaise,
  rupeesToPaise,
  type FeatureFlags,
} from '@sudsflow/shared';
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
  const [equipName, setEquipName] = useState('');
  const [equipBay, setEquipBay] = useState('Bay 1');

  const { data: featureFlags } = useQuery({
    queryKey: ['feature-flags'],
    queryFn: () => apiRequest<FeatureFlags>('/api/settings/features'),
  });
  const equipmentEnabled = (featureFlags ?? DEFAULT_FEATURE_FLAGS).equipmentTracker;

  const { data: equipmentData } = useQuery({
    queryKey: ['equipment'],
    queryFn: () =>
      apiRequest<{
        assets: Array<{
          id: string;
          name: string;
          category: string;
          bayNumber: string | null;
          status: string;
        }>;
        capacity: { totalBays: number; availableBays: number; outOfServiceBays: string[] };
        monthlyCostPaise: number;
      }>('/api/inventory/equipment'),
    enabled: equipmentEnabled,
  });

  const addEquipMutation = useMutation({
    mutationFn: () =>
      apiRequest('/api/inventory/equipment', {
        method: 'POST',
        body: JSON.stringify({
          name: equipName.trim(),
          category: 'pressure_washer',
          bayNumber: equipBay.trim() || null,
        }),
      }),
    onSuccess: () => {
      setEquipName('');
      void qc.invalidateQueries({ queryKey: ['equipment'] });
      pushToast({ title: 'Equipment registered', variant: 'success' });
    },
  });

  const repairEquipMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/inventory/equipment/${id}/service`, {
        method: 'POST',
        body: JSON.stringify({ notes: 'Marked working', costPaise: 0, confirmExpense: false }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['equipment'] });
      pushToast({ title: 'Equipment marked working', variant: 'success' });
    },
  });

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

      {equipmentEnabled && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-sm">Equipment &amp; Maintenance Tracker</h2>
              <p className="text-xs text-[var(--sf-text-muted)]">
                Active Bays: {equipmentData?.capacity.availableBays ?? 4}/
                {equipmentData?.capacity.totalBays ?? 4} · Maintenance Spend:{' '}
                {formatINRFromPaise(equipmentData?.monthlyCostPaise ?? 0)}
              </p>
            </div>
            {(equipmentData?.capacity.outOfServiceBays.length ?? 0) > 0 && (
              <Badge variant="coral">
                Out of Service: {equipmentData?.capacity.outOfServiceBays.join(', ')}
              </Badge>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Input
              label="Equipment Name"
              value={equipName}
              onChange={(e) => setEquipName(e.target.value)}
              placeholder="Pressure Washer / Vacuum"
            />
            <Input
              label="Bay"
              value={equipBay}
              onChange={(e) => setEquipBay(e.target.value)}
              placeholder="Bay 1"
            />
            <div className="flex items-end">
              <Button
                size="sm"
                loading={addEquipMutation.isPending}
                disabled={!equipName.trim()}
                onClick={() => addEquipMutation.mutate()}
              >
                + Add Equipment
              </Button>
            </div>
          </div>
          <div className="divide-y divide-[var(--sf-border)]">
            {(equipmentData?.assets ?? []).map((eqItem) => (
              <div key={eqItem.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold">{eqItem.name}</span>
                  {eqItem.bayNumber ? ` · ${eqItem.bayNumber}` : ''}
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      eqItem.status === 'working'
                        ? 'mint'
                        : eqItem.status === 'out_of_service'
                          ? 'coral'
                          : 'gold'
                    }
                  >
                    {eqItem.status.replace(/_/g, ' ')}
                  </Badge>
                  {eqItem.status !== 'working' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => repairEquipMutation.mutate(eqItem.id)}
                    >
                      Mark Working
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
