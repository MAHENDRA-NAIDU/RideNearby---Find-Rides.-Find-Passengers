/**
 * Standardized API response helpers.
 * All routes use these helpers to keep response shapes consistent.
 */
import { Response } from 'express';

export interface ApiResponse<T = undefined> {
  code: number;
  message: string;
  data?: T;
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  message = 'Success',
  statusCode = 200
): void {
  res.status(statusCode).json({
    code: statusCode,
    message,
    data,
  } satisfies ApiResponse<T>);
}

export function sendCreated<T>(res: Response, data: T, message = 'Created'): void {
  sendSuccess(res, data, message, 201);
}

export function sendNoContent(res: Response): void {
  res.status(204).send();
}

export function sendError(
  res: Response,
  statusCode: number,
  message: string,
  errorCode?: string
): void {
  res.status(statusCode).json({
    code: statusCode,
    message,
    ...(errorCode && { errorCode }),
  });
}

export function sendValidationError(res: Response, message: string): void {
  sendError(res, 400, message, 'VALIDATION_ERROR');
}

export function sendUnauthorized(res: Response, message = 'Authentication required.'): void {
  sendError(res, 401, message, 'UNAUTHORIZED');
}

export function sendForbidden(res: Response, message = 'Access denied.'): void {
  sendError(res, 403, message, 'FORBIDDEN');
}

export function sendNotFound(res: Response, message = 'Resource not found.'): void {
  sendError(res, 404, message, 'NOT_FOUND');
}

export function sendConflict(res: Response, message: string): void {
  sendError(res, 409, message, 'CONFLICT');
}

export function sendServerError(res: Response, message = 'Internal server error.'): void {
  sendError(res, 500, message, 'INTERNAL_ERROR');
}

