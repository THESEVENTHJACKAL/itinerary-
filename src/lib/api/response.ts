import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';

export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VERSION_CONFLICT'
  | 'SCHEDULE_CONFLICT'
  | 'AI_UNAVAILABLE'
  | 'QUOTA_EXCEEDED'
  | 'UNSUPPORTED_FILE'
  | 'SCANNED_PDF_UNSUPPORTED'
  | 'INTERNAL_ERROR';

export function apiError(
  status: number,
  code: ApiErrorCode,
  message: string,
  details?: Record<string, unknown>,
) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details ? { details } : {}),
        requestId: `req_${randomUUID()}`,
      },
    },
    { status },
  );
}

export function apiOk<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}
