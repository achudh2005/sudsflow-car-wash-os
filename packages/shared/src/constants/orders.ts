export const ORDER_STATUS = {
  RECEIVED: 'received',
  WAITING: 'waiting',
  WASHING_STARTED: 'washing_started',
  EXTERIOR_CLEANING: 'exterior_cleaning',
  INTERIOR_CLEANING: 'interior_cleaning',
  WASHING_COMPLETED: 'washing_completed',
  QUALITY_CHECK: 'quality_check',
  READY_FOR_PICKUP: 'ready_for_pickup',
  DELIVERED: 'delivered',
  ON_HOLD: 'on_hold',
  CANCELLED: 'cancelled',
} as const;

export type OrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  received: 'Vehicle Received',
  waiting: 'Waiting for Wash',
  washing_started: 'Washing Started',
  exterior_cleaning: 'Exterior Cleaning',
  interior_cleaning: 'Interior Cleaning',
  washing_completed: 'Washing Completed',
  quality_check: 'Quality Check',
  ready_for_pickup: 'Ready for Pickup',
  delivered: 'Delivered to Customer',
  on_hold: 'On Hold',
  cancelled: 'Cancelled',
};

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  ORDER_STATUS.RECEIVED,
  ORDER_STATUS.WAITING,
  ORDER_STATUS.WASHING_STARTED,
  ORDER_STATUS.EXTERIOR_CLEANING,
  ORDER_STATUS.INTERIOR_CLEANING,
  ORDER_STATUS.WASHING_COMPLETED,
  ORDER_STATUS.QUALITY_CHECK,
  ORDER_STATUS.READY_FOR_PICKUP,
  ORDER_STATUS.DELIVERED,
];

/**
 * Strict state machine transitions. Invalid jumps are blocked by the backend.
 */
export const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  received: [ORDER_STATUS.WAITING, ORDER_STATUS.WASHING_STARTED, ORDER_STATUS.ON_HOLD, ORDER_STATUS.CANCELLED],
  waiting: [ORDER_STATUS.WASHING_STARTED, ORDER_STATUS.ON_HOLD, ORDER_STATUS.CANCELLED],
  washing_started: [ORDER_STATUS.EXTERIOR_CLEANING, ORDER_STATUS.INTERIOR_CLEANING, ORDER_STATUS.WASHING_COMPLETED, ORDER_STATUS.ON_HOLD, ORDER_STATUS.CANCELLED],
  exterior_cleaning: [ORDER_STATUS.INTERIOR_CLEANING, ORDER_STATUS.WASHING_COMPLETED, ORDER_STATUS.ON_HOLD],
  interior_cleaning: [ORDER_STATUS.WASHING_COMPLETED, ORDER_STATUS.ON_HOLD],
  washing_completed: [ORDER_STATUS.QUALITY_CHECK, ORDER_STATUS.ON_HOLD],
  quality_check: [
    ORDER_STATUS.READY_FOR_PICKUP,
    ORDER_STATUS.EXTERIOR_CLEANING, // Failed QC rework
    ORDER_STATUS.INTERIOR_CLEANING, // Failed QC rework
    ORDER_STATUS.ON_HOLD,
  ],
  ready_for_pickup: [ORDER_STATUS.DELIVERED, ORDER_STATUS.ON_HOLD],
  delivered: [],
  on_hold: [
    ORDER_STATUS.WAITING,
    ORDER_STATUS.WASHING_STARTED,
    ORDER_STATUS.EXTERIOR_CLEANING,
    ORDER_STATUS.INTERIOR_CLEANING,
    ORDER_STATUS.QUALITY_CHECK,
    ORDER_STATUS.CANCELLED,
  ],
  cancelled: [],
};

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return false;
  return ORDER_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

export const VEHICLE_CATEGORIES = [
  'hatchback',
  'sedan',
  'suv',
  'muv',
  'pickup',
  'two_wheeler',
] as const;

export type VehicleCategory = (typeof VEHICLE_CATEGORIES)[number];

export const VEHICLE_CATEGORY_LABELS: Record<VehicleCategory, string> = {
  hatchback: 'Hatchback',
  sedan: 'Sedan',
  suv: 'SUV',
  muv: 'MUV',
  pickup: 'Pickup',
  two_wheeler: 'Two-Wheeler',
};
