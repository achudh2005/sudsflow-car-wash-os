import type { Response } from 'express';
import type { ApiErrorEnvelope, ApiSuccessEnvelope } from '@sudsflow/shared';

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  meta?: ApiSuccessEnvelope<T>['meta'],
): void {
  const payload: ApiSuccessEnvelope<T> = {
    success: true,
    data,
    ...(meta ? { meta } : {}),
  };
  res.status(statusCode).json(payload);
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown,
  requestId?: string,
): void {
  const payload: ApiErrorEnvelope = {
    success: false,
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
    ...(requestId ? { meta: { requestId } } : {}),
  };
  res.status(statusCode).json(payload);
}
