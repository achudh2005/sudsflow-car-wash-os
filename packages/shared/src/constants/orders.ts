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
