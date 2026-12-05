import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';
import { sendError } from '../utils/response.js';
import { logger } from '../config/logger.js';

export function notFoundHandler(req: Request, res: Response): void {
  sendError(res, 404, 'ERR_NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`);
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof ZodError) {
    sendError(res, 400, 'ERR_VALIDATION', 'Validation failed', err.flatten().fieldErrors);
    return;
  }

  logger.error({ err, path: req.originalUrl, method: req.method }, 'Unhandled API error');
  sendError(res, 500, 'ERR_INTERNAL', 'An unexpected server error occurred');
}
