import { describe, expect, it } from 'vitest';
import { ORDER_STATUS, canTransitionOrderStatus } from '../constants/orders.js';

describe('Order status state machine', () => {
  it('allows valid sequential and QC-rework transitions', () => {
    expect(canTransitionOrderStatus(ORDER_STATUS.RECEIVED, ORDER_STATUS.WAITING)).toBe(true);
    expect(canTransitionOrderStatus(ORDER_STATUS.WASHING_COMPLETED, ORDER_STATUS.QUALITY_CHECK)).toBe(true);
    expect(canTransitionOrderStatus(ORDER_STATUS.QUALITY_CHECK, ORDER_STATUS.READY_FOR_PICKUP)).toBe(true);
    expect(canTransitionOrderStatus(ORDER_STATUS.QUALITY_CHECK, ORDER_STATUS.EXTERIOR_CLEANING)).toBe(true);
    expect(canTransitionOrderStatus(ORDER_STATUS.READY_FOR_PICKUP, ORDER_STATUS.DELIVERED)).toBe(true);
  });

  it('blocks invalid jumps and terminal transitions', () => {
    expect(canTransitionOrderStatus(ORDER_STATUS.RECEIVED, ORDER_STATUS.READY_FOR_PICKUP)).toBe(false);
    expect(canTransitionOrderStatus(ORDER_STATUS.RECEIVED, ORDER_STATUS.DELIVERED)).toBe(false);
    expect(canTransitionOrderStatus(ORDER_STATUS.DELIVERED, ORDER_STATUS.WASHING_STARTED)).toBe(false);
    expect(canTransitionOrderStatus(ORDER_STATUS.CANCELLED, ORDER_STATUS.RECEIVED)).toBe(false);
  });
});
