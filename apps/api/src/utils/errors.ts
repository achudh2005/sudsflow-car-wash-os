export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export const Errors = {
  unauthorized: (message = 'Authentication required') =>
    new AppError(401, 'ERR_UNAUTHORIZED', message),
  forbidden: (message = 'You do not have permission to perform this action') =>
    new AppError(403, 'ERR_FORBIDDEN', message),
  notFound: (resource = 'Resource') =>
    new AppError(404, 'ERR_NOT_FOUND', `${resource} not found`),
  conflict: (message: string) => new AppError(409, 'ERR_CONFLICT', message),
  validation: (message: string, details?: unknown) =>
    new AppError(400, 'ERR_VALIDATION', message, details),
  tooManyRequests: (message = 'Too many requests, please try again later') =>
    new AppError(429, 'ERR_RATE_LIMITED', message),
  internal: (message = 'An unexpected error occurred') =>
    new AppError(500, 'ERR_INTERNAL', message),
};
